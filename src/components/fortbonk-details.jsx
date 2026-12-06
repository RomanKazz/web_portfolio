import { useLanguage } from "@/language";
export function FortbonkDetails() {
  const { t } = useLanguage();
  return (
    <div className="project-more-content fortbonk-details">
      <h4>{t("aboutGame")}</h4>
      <p className="fortbonk-details-intro">{t("runIntro")}</p>
      <div className="fortbonk-details-grid">
        <div>
          <h5>{t("exploration")}</h5>
          <p>{t("explorationInfo")}</p>
        </div>
        <div>
          <h5>{t("fortifications")}</h5>
          <p>{t("fortificationsInfo")}</p>
        </div>
        <div>
          <h5>{t("progression")}</h5>
          <p>{t("progressionInfo")}</p>
        </div>
        <div>
          <h5>{t("underTheHood")}</h5>
          <p>{t("underTheHoodInfo")}</p>
        </div>
      </div>
      <p className="fortbonk-details-status">{t("gameStatus")}</p>
    </div>
  );
}
