/* Brand logo, used in the footer. */
export default function Lockup({ className = "" }) {
  return (
    <div className={`lockup${className ? " " + className : ""}`}>
      <img className="lk-logo" src="/asset/sedaapi.png" alt="SEDAAPI" width="953" height="681" loading="lazy" />
    </div>
  );
}
