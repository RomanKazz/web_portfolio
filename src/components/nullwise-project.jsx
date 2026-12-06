import { useLanguage } from "@/language";
import { ArrowUpRight, Instagram, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";

const covers = [
  {
    className: "nullwise-video-cubes",
    src: "nullwise-cubes.png",
    views: "cubeViews",
    alt: "cubeAlt",
  },
  {
    className: "nullwise-video-galton",
    src: "nullwise-galton.png",
    views: "galtonViews",
    alt: "galtonAlt",
  },
  {
    className: "nullwise-video-knight",
    src: "nullwise-knight.png",
    views: "knightViews",
    alt: "knightAlt",
  },
];

export function NullwiseProject() {
  const { t } = useLanguage();
  return (
    <article className="game-project nullwise-project">
      <div className="nullwise-gallery" aria-label={t("examples")}>
        {covers.map(({ className, src, alt, views }) => (
          <div className={`nullwise-video ${className}`} key={className}>
            <img
              src={`${import.meta.env.BASE_URL}${src}`}
              alt={t(alt)}
              loading="lazy"
              width="941"
              height="1672"
            />
            <div className="nullwise-views" aria-label={`${t(views)} ${t("views")}`}>
              <Eye size={15} aria-hidden="true" />
              <span>{t(views)}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="game-notes nullwise-notes">
        <h3 data-ledge="nullwise">
          nullwise<span className="orange">.</span>
        </h3>
        <p>{t("nullwiseIntro")} <strong>Manim</strong>, <strong>Fish Audio</strong> {t("and")}{" "}
          <strong>{t("aiAgents")}</strong>{t("editing")}{" "}
          <strong>After Effects</strong>.
        </p>
        <div className="nullwise-results">
          <span className="nullwise-results-label">{t("firstMonth")}</span>
          <dl className="nullwise-stats">
            <div>
              <dt>{t("views")}</dt>
              <dd>20M+</dd>
            </div>
            <div>
              <dt>{t("subscribers")}</dt>
              <dd data-star="subscribers">20K+</dd>
            </div>
            <div>
              <dt>{t("platforms")}</dt>
              <dd>3</dd>
            </div>
          </dl>
        </div>
        <ul className="project-chips" aria-label={t("tools")}>
          <li>Manim</li>
          <li>Fish Audio</li>
          <li>{t("aiTag")}</li>
          <li>After Effects</li>
        </ul>
        <div className="project-actions">
          <Button asChild className="project-primary">
            <a
              href="https://www.youtube.com/@nullwise_ru"
              target="_blank"
              rel="noreferrer"
            >
              YouTube <ArrowUpRight size={17} />
            </a>
          </Button>
          <a
            className="text-link"
            href="https://www.instagram.com/nullwise_ru/"
            target="_blank"
            rel="noreferrer"
          >
            <Instagram size={18} /> Instagram <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </article>
  );
}
