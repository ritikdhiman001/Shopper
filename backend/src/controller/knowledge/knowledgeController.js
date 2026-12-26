import { sendServerError } from "../../lib/errors.js";
import { getKnowledgeDir } from "../../knowledge/config.js";
import {
  KnowledgeError,
  createDocument,
  deleteDocument,
  listDocuments,
  readDocument,
  updateDocument,
} from "../../knowledge/documents.js";
import {
  getIndexStats,
  invalidateKnowledgeIndex,
  searchKnowledge,
} from "../../knowledge/index.js";

/**
 * Admin-only knowledge base management.
 *
 * Every filesystem operation goes through the knowledge repository, which
 * validates ids against a strict pattern and proves the resolved path stays
 * inside the knowledge directory. The HTTP layer never accepts a path — only
 * a document id.
 */

const fail = (res, error, message) => {
  if (error instanceof KnowledgeError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
    });
  }
  if (["EROFS", "EACCES", "EPERM"].includes(error?.code)) {
    return res.status(503).json({
      success: false,
      message: "The knowledge base is read-only on this deployment",
    });
  }
  return sendServerError(res, error, message);
};

const pickPayload = (body = {}) => ({
  id: body.id,
  title: body.title,
  summary: body.summary,
  tags: body.tags,
  scope: body.scope,
  content: body.content,
  updated: body.updated,
});

export const listKnowledgeDocuments = async (req, res) => {
  try {
    const root = getKnowledgeDir();
    const documents = await listDocuments(root);
    const index = await getIndexStats(root);
    return res.status(200).json({
      success: true,
      data: { documents, index },
    });
  } catch (error) {
    return fail(res, error, "Could not load the knowledge base");
  }
};

export const getKnowledgeDocument = async (req, res) => {
  try {
    const document = await readDocument(req.params.id, getKnowledgeDir());
    return res.status(200).json({ success: true, data: document });
  } catch (error) {
    return fail(res, error, "Could not load the knowledge document");
  }
};

export const createKnowledgeDocument = async (req, res) => {
  try {
    const root = getKnowledgeDir();
    const document = await createDocument(pickPayload(req.body), root);
    invalidateKnowledgeIndex(root);
    return res.status(201).json({
      success: true,
      message: "Knowledge document created",
      data: document,
    });
  } catch (error) {
    return fail(res, error, "Could not create the knowledge document");
  }
};

export const updateKnowledgeDocument = async (req, res) => {
  try {
    const root = getKnowledgeDir();
    const document = await updateDocument(
      req.params.id,
      pickPayload(req.body),
      root,
    );
    invalidateKnowledgeIndex(root);
    return res.status(200).json({
      success: true,
      message: "Knowledge document updated",
      data: document,
    });
  } catch (error) {
    return fail(res, error, "Could not update the knowledge document");
  }
};

export const deleteKnowledgeDocument = async (req, res) => {
  try {
    const root = getKnowledgeDir();
    const result = await deleteDocument(req.params.id, root);
    invalidateKnowledgeIndex(root);
    return res.status(200).json({
      success: true,
      message: "Knowledge document deleted",
      data: result,
    });
  } catch (error) {
    return fail(res, error, "Could not delete the knowledge document");
  }
};

/**
 * Admin-only retrieval preview. Useful for checking that a newly added
 * document is picked up, and for debugging the future chatbot without
 * calling an AI provider.
 */
export const searchKnowledgeDocuments = async (req, res) => {
  try {
    const query = req.query.q ?? req.body?.q ?? req.body?.query;
    const scope = req.query.scope === "public" ? "public" : "all";
    const result = await searchKnowledge(query, {
      root: getKnowledgeDir(),
      scope,
    });
    return res.status(200).json({
      success: true,
      data: {
        hasAnswer: result.hasAnswer,
        reason: result.reason,
        matches: result.matches.map(({ text, ...match }) => match),
      },
    });
  } catch (error) {
    return fail(res, error, "Could not search the knowledge base");
  }
};
