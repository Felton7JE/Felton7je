import React, { Suspense, lazy } from "react";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import Home from "@/pages/Home";
import PrivacyPolicy from "@/pages/PrivacyPolicy";
import ScrollAnimation from "@/components/ScrollAnimation";

const ForMineGallery = lazy(() => import("@/pages/ForMineGallery"));

function ForMineRoute() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#0c0a09] text-[#e3b978] gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#e3b978]/30 border-t-[#e3b978] animate-spin" />
          <span className="text-xs font-mono uppercase tracking-[0.22em] text-[#cfc2b0]">
            Carregando Galeria 3D...
          </span>
        </div>
      }
    >
      <ForMineGallery />
    </Suspense>
  );
}

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/formine"} component={ForMineRoute} />
      <Route path={"/formine/"} component={ForMineRoute} />
      <Route path={"/privacy"} component={PrivacyPolicy} />
      <Route path={"/privacy-policy"} component={PrivacyPolicy} />
      <Route path={"/privacy/mcleanconnect"} component={PrivacyPolicy} />
      <Route path={"/mcleanconnect/privacy"} component={PrivacyPolicy} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

function AppShell() {
  const [location] = useLocation();
  const showPortfolioBackground = location === "/";

  return (
    <>
      {showPortfolioBackground && <ScrollAnimation global />}
      <Router />
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ThemeProvider defaultTheme="dark">
          <AppShell />
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

export default App;
