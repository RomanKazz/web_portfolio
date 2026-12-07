import { useLanguage, LanguageProvider } from "@/language";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, Github, Sun, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import "./index.css";
import "./motion.css";
import { usePageMotion } from "@/hooks/use-page-motion";
import { ContactSection } from "@/components/contact-section";
import { NullwiseProject } from "@/components/nullwise-project";
import { FortbonkDetails } from "@/components/fortbonk-details";
import { Magic } from "./components/magic";

function App() {
  const { t, language, toggleLanguage } = useLanguage();
  usePageMotion();
  const [page, setPage] = useState(() => ({
    path: location.pathname,
    session: JSON.parse(document.getElementById("magic-session")?.textContent || "null"),
  }));
  const onMagicPage = page.path === "/magic";
  React.useEffect(() => {
    const syncPage = () => setPage({ path: location.pathname });
    window.addEventListener("popstate", syncPage);
    return () => window.removeEventListener("popstate", syncPage);
  }, []);
  React.useEffect(() => {
    document.title = onMagicPage ? t("gameName") + " | Magic" : t("pageTitle");
  }, [onMagicPage, t]);
  function enterMagic(event) {
    const link = event.currentTarget;
    if (link.origin !== location.origin || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    if (onMagicPage) return;
    event.preventDefault();
    history.pushState({ fromPortfolio: true }, "", link.href);
    setPage({ path: link.pathname });
  }
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);
  const [photo, setPhoto] = useState(true);
  const [projectDetails, setProjectDetails] = useState(false);
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("portfolio-paper-theme", theme);
    } catch {}
  }, [theme]);
  return (
    <>
      <header className="shell header">
        <a className="wordmark" href="#home" aria-label={t("homeLink")}>
          rk<span>.</span>
        </a>
        <nav aria-label={t("navigation")}>
          <a href="#about">{t("about")}</a>
          <a href="#projects">{t("projects")}</a>
          <a href="#interests">{t("beyondCode")}</a>
        </nav>
        <div className="header-right">
          <button type="button" className="language-toggle" onClick={toggleLanguage}
            lang={language === "ru" ? "en" : "ru"}
            aria-label={language === "ru" ? "Switch to English" : "Переключить на русский"}>
            {language === "ru" ? "EN" : "RU"}
          </button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              theme === "dark"
                ? t("lightTheme")
                : t("darkTheme")
            }
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <span className="theme-symbol" key={theme}>
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </span>
          </Button>
          <a className="contact-nav" href="#contact">{t("contacts")} <ArrowUpRight size={16} />
          </a>
        </div>
      </header>
      <main id="home">
        <section className="shell hero">
          <div className="hero-grid">
            <div>
              <h1>
                <span>{t("firstName")}</span>
                <br />
                <span data-ledge="name">{t("surname")}</span>
                <span className="orange" data-launch-dot="">.</span>
              </h1>
              <p className="hero-description">{t("intro")}</p>
              <div className="hero-actions">
                <Button asChild>
                  <a href="#projects">{t("myProjects")} <ArrowUpRight size={18} />
                  </a>
                </Button>
                <Magic key={onMagicPage} onMagicPage={onMagicPage} initialSession={page.session} enterMagic={enterMagic} />
                <a
                  href="https://github.com/RomanKazz"
                  target="_blank"
                  rel="noreferrer"
                  className="text-link"
                >
                  <Github size={18} /> GitHub <ArrowUpRight size={14} />
                </a>
              </div>
            </div>
            <div className="portrait">
              {photo ? (
                <img
                  src={`${import.meta.env.BASE_URL}portrait.jpg`}
                  alt={t("name")}
                  onError={() => setPhoto(false)}
                />
              ) : (
                <div
                  className="monogram"
                  aria-label={t("portraitPlaceholder")}
                >
                  <span>{t("initials")}</span>
                  <small>{t("photoSoon")}</small>
                </div>
              )}
            </div>
          </div>
        </section>
        <section id="about" className="shell section about about-editorial">
          <h2 data-ledge="about">{t("about")}</h2>
          <h3>{t("aboutHeading")}<span className="orange">.</span>
          </h3>
          <p>{t("education")}</p>
          <p>{t("interests")}</p>
          <p>{t("motivation")}</p>
        </section>
        <section id="projects" className="shell section">
          <div className="section-heading">
            <h2>{t("projects")}</h2>
          </div>
          <article className="game-project">
            <a
              className="game-preview"
              href={`${import.meta.env.BASE_URL}fortbonk.png`}
              target="_blank"
              rel="noreferrer"
              aria-label={t("screenshotLink")}
            >
              <img
                src={`${import.meta.env.BASE_URL}fortbonk.png`}
                alt={t("screenshotAlt")}
                loading="lazy"
                width="2044"
                height="1248"
              />
            </a>
            <div className="game-notes">
              <h3 data-ledge="fortbonk">
                Fortbonk<span className="orange">.</span>
              </h3>
              <p>{t("fortbonkIntro")}</p>
              <ul className="project-chips" aria-label={t("tech")}>
                <li>C++20</li>
                <li>raylib</li>
              </ul>
              <div className="project-actions">
                <Button
                  className="project-toggle project-primary"
                  aria-label={projectDetails ? t("showLess") : t("showMore")}
                  aria-expanded={projectDetails}
                  aria-controls="fortbonk-details"
                  onClick={() => setProjectDetails(!projectDetails)}
                >
                  <span className="toggle-label" aria-hidden="true">
                    <span className="toggle-label-more">{t("showMore")}</span>
                    <span className="toggle-label-less">{t("showLess")}</span>
                  </span>
                  <ArrowUpRight size={17} />
                </Button>
              </div>
            </div>
            <div
              id="fortbonk-details"
              className="project-more"
              data-open={projectDetails}
              aria-hidden={!projectDetails}
              inert={!projectDetails}
            >
              <div className="project-more-clip">
                <FortbonkDetails />
              </div>
            </div>
          </article>
          <NullwiseProject />
        </section>
        <section id="interests" className="shell section interests">
          <h2>{t("beyondCode")}</h2>
          <article className="powerlifting-card">
            <img
              data-ledge="gym" className="powerlifting-photo"
              src={`${import.meta.env.BASE_URL}powerlifting.png`}
              alt={t("liftingAlt")}
              loading="lazy"
              width="1145"
              height="1374"
            />
            <div className="powerlifting-content">
              <h3>{t("lifting")}<span className="orange">.</span>
              </h3>
              <p>{t("liftingIntro")}</p>
              <dl className="lift-stats">
                <div>
                  <dt>{t("squat")}</dt>
                  <dd>
                    180 <span>{t("kg")}</span>
                  </dd>
                </div>
                <div>
                  <dt>{t("bench")}</dt>
                  <dd>
                    110 <span>{t("kg")}</span>
                  </dd>
                </div>
                <div>
                  <dt>{t("deadlift")}</dt>
                  <dd>
                    210 <span>{t("kg")}</span>
                  </dd>
                </div>
              </dl>
              <div className="powerlifting-total">
                <strong>
                  500 <span>{t("kg")}</span>
                </strong>
                <span>{t("total")}</span>
              </div>
            </div>
          </article>
        </section>
        <ContactSection />
      </main>
      <footer className="shell">
        <span>© {new Date().getFullYear()} {t("fullName")}</span>
        <a data-ledge="finish" href="#home">{t("backToTop")}</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <LanguageProvider><App /></LanguageProvider>
  </React.StrictMode>,
);
