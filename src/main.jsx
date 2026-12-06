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
  usePageMotion();
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("portfolio-paper-theme") || "light";
    } catch {
      return "light";
    }
  });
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
        <a className="wordmark" href="#home" aria-label="На главную">
          rk<span>.</span>
        </a>
        <nav aria-label="Основная навигация">
          <a href="#about">Обо мне</a>
          <a href="#projects">Проекты</a>
          <a href="#interests">Вне кода</a>
        </nav>
        <div className="header-right">
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              theme === "dark"
                ? "Включить светлую тему"
                : "Включить тёмную тему"
            }
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <span className="theme-symbol" key={theme}>
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </span>
          </Button>
          <a className="contact-nav" href="#contact">
            Контакты <ArrowUpRight size={16} />
          </a>
        </div>
      </header>
      <main id="home">
        <section className="shell hero">
          <div className="hero-grid">
            <div>
              <h1>
                <span>Роман</span>
                <br />
                <span data-ledge="name">Казачков</span>
                <span className="orange">.</span>
              </h1>
              <p className="hero-description">Студент и разработчик игр.</p>
              <div className="hero-actions">
                <Button asChild>
                  <a href="#projects">
                    Мои проекты <ArrowUpRight size={18} />
                  </a>
                </Button>
                <Magic />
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
                  alt="Роман Казачков"
                  onError={() => setPhoto(false)}
                />
              ) : (
                <div
                  className="monogram"
                  aria-label="Место для фотографии Романа"
                >
                  <span>РК</span>
                  <small>ФОТО СКОРО ПОЯВИТСЯ</small>
                </div>
              )}
            </div>
          </div>
        </section>
        <section id="about" className="shell section about about-editorial">
          <h2 data-ledge="about">Обо <span data-magic="slide">мне</span></h2>
          <h3>
            Изучаю новое. <span data-magic="danger">Пробую</span> на практике<span className="orange">.</span>
          </h3>
          <p>
            Учусь на втором курсе математико-механического факультета СПбГУ по
            направлению «Программная инженерия».
          </p>
          <p>
            Интересуюсь программированием, искусственным интеллектом и дизайном
            интерфейсов. Люблю изучать новые технологии, разбираться в сложных
            задачах и создавать собственные проекты.
          </p>
          <p>
            Для меня программирование прежде всего способ воплощать идеи в
            жизнь.
          </p>
        </section>
        <section id="projects" className="shell section">
          <div className="section-heading">
            <h2>Проекты</h2>
          </div>
          <article className="game-project">
            <a
              className="game-preview"
              href={`${import.meta.env.BASE_URL}fortbonk.png`}
              target="_blank"
              rel="noreferrer"
              aria-label="Открыть скриншот Fortbonk в полном размере (новая вкладка)"
            >
              <img
                src={`${import.meta.env.BASE_URL}fortbonk.png`}
                alt="Fortbonk: деревянная база с орудиями, вид от первого лица"
                loading="lazy"
                width="2044"
                height="1248"
              />
            </a>
            <div className="game-notes">
              <h3 data-ledge="fortbonk">
                Fortbonk<span className="orange">.</span>
              </h3>
              <p>
                Делаю игру от первого лица, сочетающую survivors-like и tower
                defense. Днём собираешь ресурсы и постепенно строишь базу, ночью
                защищаешь её от волн <span data-magic="danger">врагов.</span>
              </p>
              <ul className="project-chips" aria-label="Технологии проекта">
                <li data-magic="lift">C++20</li>
                <li>raylib</li>
              </ul>
              <div className="project-actions">
                <Button
                  className="project-toggle project-primary"
                  aria-label={projectDetails ? "Свернуть" : "Подробнее"}
                  aria-expanded={projectDetails}
                  aria-controls="fortbonk-details"
                  onClick={() => setProjectDetails(!projectDetails)}
                >
                  <span className="toggle-label" aria-hidden="true">
                    <span className="toggle-label-more">Подробнее</span>
                    <span className="toggle-label-less">Свернуть</span>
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
          <h2>Вне кода</h2>
          <article className="powerlifting-card">
            <img
              data-ledge="gym" className="powerlifting-photo"
              src={`${import.meta.env.BASE_URL}powerlifting.png`}
              alt="Роман выполняет становую тягу в тренажёрном зале"
              loading="lazy"
              width="1145"
              height="1374"
            />
            <div className="powerlifting-content">
              <h3>
                Пауэрлифтинг<span className="orange">.</span>
              </h3>
              <p>
                Вне программирования тренируюсь и улучшаю результаты в
                троеборье. Разбираюсь в технике и биомеханике упражнений,
                отслеживаю прогресс и ставлю новые цели.
              </p>
              <dl className="lift-stats">
                <div>
                  <dt>Присед</dt>
                  <dd>
                    180 <span>кг</span>
                  </dd>
                </div>
                <div>
                  <dt data-magic="lift">Жим</dt>
                  <dd>
                    110 <span>кг</span>
                  </dd>
                </div>
                <div>
                  <dt data-magic="danger">Становая</dt>
                  <dd>
                    210 <span>кг</span>
                  </dd>
                </div>
              </dl>
              <div className="powerlifting-total">
                <strong>
                  500 <span>кг</span>
                </strong>
                <span>Текущая сумма в троеборье</span>
              </div>
            </div>
          </article>
        </section>
        <ContactSection />
      </main>
      <footer className="shell">
        <span>© {new Date().getFullYear()} Казачков Роман Андреевич</span>
        <a data-ledge="finish" href="#home">Наверх ↑</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
