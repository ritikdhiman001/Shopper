import { Link } from "react-router-dom";
import { Home, Search } from "lucide-react";
import { Button, Container } from "../Components/UI/Primitives";

const NotFound = () => {
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand">
        Error 404
      </span>
      <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-6xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm text-neutral-500 sm:text-base">
        The page you&apos;re looking for has been moved or never existed. Let&apos;s
        get you back to something worth browsing.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link to="/">
          <Button size="lg">
            <Home size={16} /> Back to home
          </Button>
        </Link>
        <Link to="/shop">
          <Button size="lg" variant="outline">
            <Search size={16} /> Browse products
          </Button>
        </Link>
      </div>
    </Container>
  );
};

export default NotFound;
