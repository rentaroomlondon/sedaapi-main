import { useEffect, useMemo, useState } from "react";
import AppShell, { ErrorBox, Spinner } from "@/components/medintel/AppShell";
import { api } from "@/lib/medintel/api";
import { useMedIntel } from "@/lib/medintel/session";

/* Patient profile (SRS 4.3, 4.4): personal details, contact and location. */

const GULF = ["SA", "AE", "KW", "QA", "BH", "OM"]; /* listed first */
const OTHERS =
  "AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BD BB BY BE BZ BJ BM BT BO BQ BA BW BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO PK PW PS PA PG PY PE PH PN PL PT PR RE RO RU RW BL SH KN LC MF PM VC WS SM ST SN RS SC SL SG SX SK SI SB SO ZA SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA GB US UY UZ VU VA VE VN VG VI WF EH YE ZM ZW".split(" ");

function useCountries(lang) {
  return useMemo(() => {
    const names = new Intl.DisplayNames([lang], { type: "region" });
    const item = (c) => [c, names.of(c)];
    return [...GULF.map(item), ...OTHERS.map(item).sort((a, b) => a[1].localeCompare(b[1], lang))];
  }, [lang]);
}

function ProfileForm({ initial }) {
  const { t, me, lang } = useMedIntel();
  const countries = useCountries(lang);
  /* "Patient" is the placeholder the backend gives a new account */
  const [form, setForm] = useState(() => ({ ...initial, full_name: initial.full_name === "Patient" ? "" : initial.full_name }));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  const bind = (f) => ({
    name: f,
    value: form[f] ?? "",
    onChange: (e) => {
      setSaved(false);
      setForm((s) => ({ ...s, [f]: e.target.value }));
    },
  });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? null : v]));
      setForm(await api(`/v1/patients/${me.patient_id}/profile`, { method: "PUT", body }));
      setSaved(true);
    } catch (err) {
      setError(err);
    }
    setBusy(false);
  };

  return (
    <form className="mi-grid mi-profile" onSubmit={save}>
      <section className="mi-card">
        <h2 className="mi-card-title">{t("pf.personal")}</h2>
        <label className="mi-field">
          <span>{t("pf.full_name")}</span>
          <input {...bind("full_name")} required maxLength={200} autoComplete="name" dir="auto" />
        </label>
        <label className="mi-field">
          <span>{t("pf.birth_date")}</span>
          <input {...bind("birth_date")} type="date" min="1900-01-01" max={new Date().toLocaleDateString("en-CA")} autoComplete="bday" />
        </label>
        <label className="mi-field">
          <span>{t("pf.sex")}</span>
          <select {...bind("sex")}>
            <option value="">{t("pf.choose")}</option>
            <option value="female">{t("pf.female")}</option>
            <option value="male">{t("pf.male")}</option>
          </select>
        </label>
      </section>

      <section className="mi-card">
        <h2 className="mi-card-title">{t("pf.contact")}</h2>
        <label className="mi-field">
          <span>{t("pf.email")}</span>
          <input value={me.email || ""} readOnly dir="ltr" />
        </label>
        <label className="mi-field">
          <span>{t("pf.phone")}</span>
          <input {...bind("phone")} type="tel" pattern="\+?[0-9][0-9 \(\)\-]{6,24}" title={t("pf.phoneHint")} placeholder="+966 50 000 0000" autoComplete="tel" dir="ltr" />
        </label>
        <label className="mi-field">
          <span>{t("pf.country")}</span>
          <select {...bind("country")} autoComplete="country">
            <option value="">{t("pf.choose")}</option>
            {countries.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="mi-field">
          <span>{t("pf.region")}</span>
          <input {...bind("region")} maxLength={100} autoComplete="address-level1" dir="auto" />
        </label>
        <label className="mi-field">
          <span>{t("pf.city")}</span>
          <input {...bind("city")} maxLength={100} autoComplete="address-level2" dir="auto" />
        </label>
      </section>

      <div className="mi-card wide">
        <ErrorBox error={error} />
        {saved && (
          <div className="mi-alert ok" role="status">
            {t("pf.saved")}
          </div>
        )}
        <div className="mi-row-end">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? t("loading") : t("pf.save")}
          </button>
        </div>
      </div>
    </form>
  );
}

function Profile() {
  const { t, me } = useMedIntel();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    api(`/v1/patients/${me.patient_id}/profile`).then(
      (p) => live && setProfile(p),
      (e) => live && setError(e)
    );
    return () => {
      live = false;
    };
  }, [me.patient_id]);

  return (
    <div className="mi-page">
      <div className="mi-page-head">
        <span className="eyebrow">{t("app.name")}</span>
        <h1 className="mi-title lg">{t("pf.title")}</h1>
        <p className="lede">{t("pf.sub")}</p>
      </div>
      <ErrorBox error={error} />
      {profile ? <ProfileForm initial={profile} /> : !error && <Spinner label={t("loading")} />}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <AppShell titleKey="pf.title">
      <Profile />
    </AppShell>
  );
}
