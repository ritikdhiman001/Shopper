import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { tokenFor as signToken } from "./helpers/tokens.js";

import app from "../app.js";
import { DEFAULT_KNOWLEDGE_DIR } from "../src/knowledge/config.js";
import {
  KnowledgeError,
  createDocument,
  deleteDocument,
  listDocuments,
  parseFrontMatter,
  readAllDocuments,
  readDocument,
  slugifyTitle,
  updateDocument,
} from "../src/knowledge/documents.js";
import {
  getIndexStats,
  invalidateKnowledgeIndex,
  searchKnowledge,
} from "../src/knowledge/index.js";
import {
  MISSING_ANSWER,
  createRagService,
} from "../src/knowledge/rag.js";

process.env.USERSECRETKEY = process.env.USERSECRETKEY || "test-secret";

const tempRoots = [];

const makeRoot = async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "shopper-kb-"));
  tempRoots.push(root);
  return root;
};

const writeDoc = async (root, id, body) => {
  await fs.writeFile(path.join(root, `${id}.md`), body, "utf8");
};

const cleanupRoots = async () => {
  while (tempRoots.length) {
    await fs.rm(tempRoots.pop(), { recursive: true, force: true });
  }
};

const expectKnowledgeError = async (promise, status) => {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof KnowledgeError, "expected a KnowledgeError");
    assert.equal(error.status, status);
    return true;
  });
};

after(cleanupRoots);

describe("knowledge base content", () => {
  it("ships every required topic as separate Markdown documents", async () => {
    const documents = await readAllDocuments(DEFAULT_KNOWLEDGE_DIR);
    const ids = documents.map((document) => document.id);
    for (const id of [
      "store",
      "faqs",
      "shipping",
      "payments",
      "returns",
      "refunds",
      "cancellations",
      "coupons",
      "support",
    ]) {
      assert.ok(ids.includes(id), `missing ${id}.md`);
    }
  });

  it("contains no order numbers, emails or other private order data", async () => {
    const documents = await readAllDocuments(DEFAULT_KNOWLEDGE_DIR);
    for (const document of documents) {
      assert.doesNotMatch(document.content, /\bSHP-\d/);
      assert.doesNotMatch(document.content, /[\w.+-]+@[\w-]+\.[\w.]+/);
      assert.doesNotMatch(document.content, /\b\d{10}\b/);
    }
  });

  it("uses only documented Shopper policies", async () => {
    const documents = await readAllDocuments(DEFAULT_KNOWLEDGE_DIR);
    const text = documents.map((document) => document.content).join("\n");
    assert.match(text, /₹999/);
    assert.match(text, /₹79/);
    assert.match(text, /2–4 business days/);
    assert.match(text, /7 days/);
    assert.match(text, /SHOPPER10/);
    // Things Shopper does not offer must not appear as promises.
    assert.doesNotMatch(text, /gift card/i);
    assert.doesNotMatch(text, /international shipping/i);
  });
});

describe("retrieval", () => {
  it("finds the shipping document for a shipping question", async () => {
    const result = await searchKnowledge("How much does shipping cost?");
    assert.equal(result.hasAnswer, true);
    assert.equal(result.matches[0].docId, "shipping");
    assert.ok(result.matches.length > 0);
  });

  it("returns the verified free-shipping and flat-fee policy", async () => {
    const result = await searchKnowledge("free shipping fee");
    assert.equal(result.hasAnswer, true);
    const context = result.matches.map((match) => match.text).join("\n");
    assert.match(context, /999/);
    assert.match(context, /79/);
  });

  it("finds returns and refunds for the right questions", async () => {
    const returns = await searchKnowledge("What is the return policy?");
    assert.equal(returns.hasAnswer, true);
    assert.ok(
      returns.matches.some((match) => ["returns", "faqs"].includes(match.docId)),
    );
    assert.match(returns.matches.map((m) => m.text).join("\n"), /7 days/);

    const refunds = await searchKnowledge("I want a refund");
    assert.equal(refunds.hasAnswer, true);
    assert.equal(refunds.matches[0].docId, "refunds");
  });

  it("finds cancellations, coupons, payments and support", async () => {
    const cancel = await searchKnowledge("Can I cancel my order?");
    assert.equal(cancel.hasAnswer, true);
    assert.ok(
      cancel.matches.some((match) =>
        ["cancellations", "faqs"].includes(match.docId),
      ),
    );

    const coupon = await searchKnowledge("Which coupons can I use?");
    assert.equal(coupon.hasAnswer, true);
    assert.equal(coupon.matches[0].docId, "coupons");

    const code = await searchKnowledge("SHOPPER10");
    assert.equal(code.hasAnswer, true);
    assert.match(code.matches[0].text, /SHOPPER10/);

    const payment = await searchKnowledge("What payment methods do you accept?");
    assert.equal(payment.hasAnswer, true);
    assert.equal(payment.matches[0].docId, "payments");

    const support = await searchKnowledge("How do I contact support?");
    assert.equal(support.hasAnswer, true);
    assert.equal(support.matches[0].docId, "support");
  });

  it("matches synonyms such as parcel and delivery", async () => {
    const result = await searchKnowledge("How long does delivery take?");
    assert.equal(result.hasAnswer, true);
    const text = result.matches.map((match) => match.text).join("\n");
    assert.match(text, /2–4 business days/);
  });

  it("returns snippets without leaking filesystem paths", async () => {
    const result = await searchKnowledge("return policy");
    for (const match of result.matches) {
      assert.doesNotMatch(match.snippet, /knowledge-base|\.md/);
    }
  });
});

describe("missing information", () => {
  it("refuses questions about products Shopper does not document", async () => {
    for (const question of [
      "Do you sell gift cards?",
      "Can I pay with Paytm?",
      "Do you offer international shipping?",
      "Do you ship to Mars?",
      "Do you have an email address?",
      "What is the quantum flux warranty?",
    ]) {
      const result = await searchKnowledge(question);
      assert.equal(result.hasAnswer, false, question);
    }
  });

  it("handles empty, stopword-only and oversized questions safely", async () => {
    const empty = await searchKnowledge("   ");
    assert.equal(empty.hasAnswer, false);
    assert.equal(empty.reason, "empty-query");

    const stopwords = await searchKnowledge("the and of to");
    assert.equal(stopwords.hasAnswer, false);
    assert.equal(stopwords.reason, "no-search-terms");

    const long = await searchKnowledge("shipping ".repeat(100));
    assert.equal(long.hasAnswer, false);
    assert.equal(long.reason, "query-too-long");
  });

  it("handles an index with no documents", async () => {
    const root = await makeRoot();
    const result = await searchKnowledge("shipping", { root });
    assert.equal(result.hasAnswer, false);
    assert.equal(result.reason, "no-knowledge");
  });
});

describe("index refresh", () => {
  it("picks up created, updated and deleted documents automatically", async () => {
    const root = await makeRoot();
    await writeDoc(
      root,
      "shipping",
      "---\ntitle: Shipping\n---\n\n## Fees\n\nShipping is free over ₹999.\n",
    );

    const before = await searchKnowledge("loyalty points rewards", { root });
    assert.equal(before.hasAnswer, false);

    await createDocument(
      {
        title: "Loyalty programme",
        summary: "Earning and using loyalty points.",
        tags: ["loyalty", "rewards", "points"],
        content: "## Earning points\n\nCollect loyalty points on every delivered order.",
      },
      root,
    );

    const created = await searchKnowledge("loyalty points rewards", { root });
    assert.equal(created.hasAnswer, true);
    assert.equal(created.matches[0].docId, "loyalty-programme");

    await updateDocument(
      "loyalty-programme",
      { content: "## Gifts\n\nWe do not run a rewards scheme." },
      root,
    );

    // Metadata still mentions loyalty, but the body no longer describes
    // delivering orders, so a body-only question must stop matching.
    const updated = await searchKnowledge("delivered order", { root });
    assert.equal(updated.hasAnswer, false);

    const stats = await getIndexStats(root);
    assert.equal(stats.documents, 2);

    await deleteDocument("loyalty-programme", root);
    const deleted = await searchKnowledge("loyalty points rewards", { root });
    assert.equal(deleted.hasAnswer, false);
    assert.equal((await listDocuments(root)).length, 1);
  });

  it("detects manual file edits without an API call", async () => {
    const root = await makeRoot();
    await writeDoc(root, "returns", "---\ntitle: Returns\n---\n\n## Window\n\nReturns within 7 days.");
    assert.equal((await searchKnowledge("warranty extension", { root })).hasAnswer, false);

    await writeDoc(
      root,
      "warranty",
      "---\ntitle: Warranty\n---\n\n## Cover\n\nEvery item has a 30-day warranty extension.",
    );

    const result = await searchKnowledge("warranty extension", { root });
    assert.equal(result.hasAnswer, true);
    assert.equal(result.matches[0].docId, "warranty");
  });
});

describe("document management", () => {
  it("parses frontmatter and round-trips documents", async () => {
    const root = await makeRoot();
    const { meta, content } = parseFrontMatter(
      "---\ntitle: Test doc\nsummary: A test\n[tags]\nupdated: 2026-01-01\n---\n\nBody",
    );
    assert.equal(meta.title, "Test doc");

    await writeDoc(
      root,
      "store",
      "---\ntitle: Store\nsummary: About\n---\n\n## One\n\nFirst.\n\n## Two\n\nSecond.",
    );
    const document = await readDocument("store", root);
    assert.equal(document.title, "Store");
    assert.equal(document.content.includes("## Two"), true);

    const listed = await listDocuments(root);
    assert.equal(listed[0].sections, 2);
    assert.equal(listed[0].content, undefined);
  });

  it("requires a title, content and valid tags", async () => {
    const root = await makeRoot();
    await expectKnowledgeError(
      createDocument({ content: "Body" }, root),
      400,
    );
    await expectKnowledgeError(
      createDocument({ title: "No body" }, root),
      400,
    );
    await expectKnowledgeError(
      createDocument({ title: "Doc", content: "Body", tags: ["ok", "bad/tag"] }, root),
      400,
    );
  });

  it("rejects duplicate ids and missing documents", async () => {
    const root = await makeRoot();
    await createDocument({ id: "dup", title: "Dup", content: "Body" }, root);
    await expectKnowledgeError(
      createDocument({ id: "dup", title: "Dup again", content: "Body" }, root),
      409,
    );
    await expectKnowledgeError(updateDocument("missing", { title: "x", content: "y" }, root), 404);
    await expectKnowledgeError(deleteDocument("missing", root), 404);
  });

  it("enforces the document size limit", async () => {
    const root = await makeRoot();
    await expectKnowledgeError(
      createDocument(
        { title: "Huge", content: "x".repeat(200_001) },
        root,
      ),
      413,
    );
  });

  it("slugifies titles safely", () => {
    assert.equal(slugifyTitle("Zebra Policy!"), "zebra-policy");
    assert.equal(slugifyTitle("  Café & Co  "), "cafe-co");
    assert.equal(slugifyTitle("../../etc/passwd"), "etc-passwd");
  });
});

describe("filesystem security", () => {
  it("rejects traversal, absolute paths and non-Markdown ids", async () => {
    const root = await makeRoot();
    for (const id of [
      "../secret",
      "../../etc/passwd",
      "/etc/passwd",
      "store.md",
      "..%2fstore",
      "sub/dir",
      "sub\\dir",
      "with space",
      "nul\u0000byte",
      "",
    ]) {
      await assert.rejects(
        readDocument(id, root),
        (error) => error instanceof KnowledgeError,
        `id ${JSON.stringify(id)} should be rejected`,
      );
    }
  });

  it("cannot write outside the knowledge directory", async () => {
    const root = await makeRoot();
    const outside = path.join(
      path.dirname(root),
      `${path.basename(root)}-outside.md`,
    );
    await expectKnowledgeError(
      createDocument(
        { id: "../escaped", title: "Escaped", content: "Bad" },
        root,
      ),
      400,
    );
    await assert.rejects(fs.access(outside));
  });

  it("ignores and refuses symlinks pointing outside the directory", async (t) => {
    const root = await makeRoot();
    const outside = path.join(os.tmpdir(), `shopper-secret-${Date.now()}.md`);
    await fs.writeFile(outside, "---\ntitle: Secret\n---\n\nPrivate order data.", "utf8");
    try {
      await fs.symlink(outside, path.join(root, "leak.md"));
    } catch (error) {
      if (error?.code === "EPERM" || error?.code === "EACCES") {
        t.skip("Symlink creation is not permitted on this platform");
        return;
      }
      throw error;
    }

    await expectKnowledgeError(readDocument("leak", root), 400);

    const listed = await listDocuments(root);
    assert.equal(listed.some((document) => document.id === "leak"), false);

    const found = await searchKnowledge("private order data", { root });
    assert.equal(found.hasAnswer, false);

    await fs.rm(outside, { force: true });
  });
});

describe("RAG service", () => {
  const fakeMatch = {
    docId: "shipping",
    title: "Shipping and delivery",
    section: "Shipping fees",
    score: 10,
    coverage: 1,
    snippet: "Shipping is free over ₹999.",
    text: "Shipping is free over ₹999. Orders below ₹999 pay a flat ₹79.",
  };

  it("returns the missing-answer message without calling a provider", async () => {
    let calls = 0;
    const service = createRagService({
      generate: async () => {
        calls += 1;
        return "hallucinated";
      },
    });

    const result = await service.answer("Do you sell gift cards?");
    assert.equal(result.answered, false);
    assert.equal(result.reason, "unknown-terms");
    assert.equal(result.answer, MISSING_ANSWER);
    assert.deepEqual(result.sources, []);
    assert.equal(calls, 0);
  });

  it("reports that no provider is configured for answerable questions", async () => {
    const service = createRagService({ search: async () => ({ hasAnswer: true, matches: [fakeMatch] }) });
    const result = await service.answer("shipping cost");
    assert.equal(result.answered, false);
    assert.equal(result.reason, "provider-not-configured");
    assert.equal(result.sources[0].docId, "shipping");
  });

  it("passes grounded messages to the injected provider", async () => {
    let received;
    const service = createRagService({
      search: async () => ({ hasAnswer: true, matches: [fakeMatch] }),
      generate: async (request) => {
        received = request;
        return "Shipping is free over ₹999 [1].";
      },
    });

    const result = await service.answer("How much is shipping?");
    assert.equal(result.answered, true);
    assert.equal(result.answer, "Shipping is free over ₹999 [1].");
    assert.equal(result.sources.length, 1);
    assert.equal(result.sources[0].title, "Shipping and delivery");
    assert.equal(received.temperature, 0.2);
    assert.equal(received.messages[0].role, "system");
    assert.match(received.messages[0].content, /only/i);
    assert.match(received.messages[1].content, /₹999/);
    assert.match(received.messages[1].content, /How much is shipping\?/);
  });

  it("never exposes raw file text through sources", async () => {
    const service = createRagService({
      search: async () => ({ hasAnswer: true, matches: [fakeMatch] }),
      generate: async () => "ok",
    });
    const result = await service.answer("shipping");
    assert.equal(result.sources[0].text, undefined);
    assert.equal(result.sources[0].docId, "shipping");
  });

  it("handles provider errors and empty output safely", async () => {
    const failing = createRagService({
      search: async () => ({ hasAnswer: true, matches: [fakeMatch] }),
      generate: async () => {
        throw new Error("provider down");
      },
    });
    const failure = await failing.answer("shipping");
    assert.equal(failure.answered, false);
    assert.equal(failure.reason, "provider-error");
    assert.equal(failure.answer, MISSING_ANSWER);

    const empty = createRagService({
      search: async () => ({ hasAnswer: true, matches: [fakeMatch] }),
      generate: async () => "   ",
    });
    const blank = await empty.answer("shipping");
    assert.equal(blank.answered, false);
    assert.equal(blank.reason, "empty-provider-response");
  });
});

describe("knowledge admin API", () => {
  let server;
  let baseUrl;
  let root;
  const previousDir = process.env.KNOWLEDGE_BASE_DIR;

  const tokenFor = (role = "ADMIN") => signToken("admin-1", role);

  const json = async (pathname, { method = "GET", body, token } = {}) => {
    const res = await fetch(`${baseUrl}${pathname}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };

  before(async () => {
    root = await makeRoot();
    process.env.KNOWLEDGE_BASE_DIR = root;
    invalidateKnowledgeIndex(root);
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    if (previousDir === undefined) delete process.env.KNOWLEDGE_BASE_DIR;
    else process.env.KNOWLEDGE_BASE_DIR = previousDir;
    await cleanupRoots();
  });

  it("rejects unauthenticated and non-admin access", async () => {
    for (const token of [undefined, tokenFor("USER")]) {
      const res = await json("/api/admin/knowledge", { token });
      assert.ok([401, 403].includes(res.status), `got ${res.status}`);
    }
  });

  it("creates, lists, reads, searches, updates and deletes as admin", async () => {
    const admin = tokenFor();

    const created = await json("/api/admin/knowledge", {
      method: "POST",
      token: admin,
      body: {
        title: "Gift wrapping",
        tags: "service, gifting",
        content: "## Availability\n\nGift wrapping is available at checkout.",
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.id, "gift-wrapping");

    const listed = await json("/api/admin/knowledge", { token: admin });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data.documents.length, 1);
    assert.ok(listed.body.data.index.documents >= 1);

    const read = await json("/api/admin/knowledge/gift-wrapping", {
      token: admin,
    });
    assert.equal(read.status, 200);
    assert.match(read.body.data.content, /Gift wrapping/);

    const search = await json("/api/admin/knowledge/search?q=gift%20wrapping", {
      token: admin,
    });
    assert.equal(search.status, 200);
    assert.equal(search.body.data.hasAnswer, true);
    assert.equal(search.body.data.matches[0].docId, "gift-wrapping");

    const update = await json("/api/admin/knowledge/gift-wrapping", {
      method: "PUT",
      token: admin,
      body: { content: "## Availability\n\nGift wrapping is paused." },
    });
    assert.equal(update.status, 200);
    assert.match(update.body.data.content, /paused/);
    assert.equal(update.body.data.title, "Gift wrapping");

    const removed = await json("/api/admin/knowledge/gift-wrapping", {
      method: "DELETE",
      token: admin,
    });
    assert.equal(removed.status, 200);

    const gone = await json("/api/admin/knowledge/gift-wrapping", {
      token: admin,
    });
    assert.equal(gone.status, 404);
  });

  it("rejects traversal ids at the HTTP layer", async () => {
    const admin = tokenFor();
    for (const id of [
      "../../etc/passwd",
      "..%2f..%2fetc%2fpasswd",
      "store.md",
    ]) {
      const res = await json(`/api/admin/knowledge/${id}`, { token: admin });
      assert.ok([400, 404].includes(res.status), `${id} -> ${res.status}`);
    }

    const created = await json("/api/admin/knowledge", {
      method: "POST",
      token: admin,
      body: { id: "../escaped", title: "Escaped", content: "Bad" },
    });
    assert.equal(created.status, 400);
  });

  it("returns 404 for an unknown document", async () => {
    const admin = tokenFor();
    const res = await json("/api/admin/knowledge/does-not-exist", {
      token: admin,
    });
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });
});
