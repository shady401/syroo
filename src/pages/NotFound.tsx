import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-black text-white px-4">
      <div className="text-center space-y-4">
        <img src="/syroo-logo.svg" alt="Syroo" className="w-12 h-12 mx-auto" />
        <h1 className="text-4xl font-bold tracking-tight">404</h1>
        <p className="text-sm text-white/60">Page not found</p>
        <a
          href="/"
          className="inline-block px-5 py-2.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-neutral-200 transition-colors"
        >
          Return to Syroo
        </a>
      </div>
    </div>
  );
};

export default NotFound;
