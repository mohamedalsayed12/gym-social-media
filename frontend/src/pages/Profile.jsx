import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import BodyMap from "../BodyMap.jsx";
import { api, logout as endSession } from "../api.js";
import { formatSet, initials, muscleLabel, ordinal } from "../format.js";

export default function Profile() {
  const navigate = useNavigate();
  const { user, setUser } = useOutletContext();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [showAccount, setShowAccount] = useState(false);
  const [username, setUsername] = useState("");
  const [bodyweight, setBodyweight] = useState("");
  const [height, setHeight] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    api(`/users/me/profile?tz=${encodeURIComponent(zone)}`)
      .then((body) => {
        if (active) setProfile(body);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!profile) return;
    setUsername(profile.username);
    setBodyweight(profile.bodyweight_kg ?? "");
    setHeight(profile.height_cm ?? "");
  }, [profile]);

  async function saveAccount(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await api("/users/me", {
        method: "PATCH",
        json: {
          username,
          bodyweight_kg: Number(bodyweight),
          height_cm: Number(height),
        },
      });
      setUser(updated);
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      setProfile(await api(`/users/me/profile?tz=${encodeURIComponent(zone)}`));
      setShowAccount(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    await endSession();
    navigate("/login");
  }

  const maxVolume = Math.max(1, ...(profile?.week.map((item) => item.volume) || [1]));

  return (
    <main className="center">
      <div className="avatar lg">{initials(user?.username || profile?.username)}</div>
      <h1 className="profile-name">{user?.username || "Lifter"}</h1>
      {profile?.bodyweight_kg != null && profile?.height_cm != null ? (
        <p className="muted">
          {profile.bodyweight_kg} kg · {profile.height_cm} cm
        </p>
      ) : null}
      {error && !profile ? (
        <>
          <p className="form-error" role="alert">
            Couldn’t load your stats. {error}
          </p>
          <button type="button" className="btn slim" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </button>
        </>
      ) : null}
      <div className="stat-grid">
        <div>
          <strong>{profile?.workouts ?? "–"}</strong>
          <span>Workouts</span>
        </div>
        <div>
          <strong>{profile?.prs_this_month ?? "–"}</strong>
          <span>PRs this month</span>
        </div>
        <div>
          <strong>{profile?.following ?? "–"}</strong>
          <span>Following</span>
        </div>
      </div>
      {profile?.percentile != null ? (
        <div className="rank-card">
          <strong>{ordinal(profile.percentile)} percentile</strong>
          <span>
            #{profile.rank} of {profile.ranked_lifters} lifters
          </span>
          <span>Estimated one-rep max per kg of bodyweight</span>
        </div>
      ) : null}
      <div className="actions">
        <button type="button" className="btn slim" onClick={() => navigate("/communities")}>
          Communities
        </button>
        <button type="button" className="btn slim" aria-expanded={showAccount} onClick={() => setShowAccount((open) => !open)}>
          Edit profile
        </button>
      </div>
      {showAccount ? (
        <form className="card" style={{ textAlign: "left", marginTop: 16 }} onSubmit={saveAccount}>
          <p className="muted">{profile?.email}</p>
          <label>
            Username
            <input value={username} onChange={(event) => setUsername(event.target.value)} required minLength={3} maxLength={32} pattern="[A-Za-z0-9_]+" />
          </label>
          <label>
            Weight (kg)
            <input value={bodyweight} onChange={(event) => setBodyweight(event.target.value)} type="number" min="20" max="400" step="0.1" required />
          </label>
          <label>
            Height (cm)
            <input value={height} onChange={(event) => setHeight(event.target.value)} type="number" min="50" max="250" step="0.1" required />
          </label>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <button className="btn" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" className="btn quiet" onClick={logout}>
            Log out
          </button>
        </form>
      ) : null}
      {profile ? (
        <>
          <section className="profile-section">
            <div className="section-head">
              <h2 className="section-label">This week</h2>
              <span className="muted">Share of sessions</span>
            </div>
            <BodyMap hits={profile.hits} />
            {profile.hits.length === 0 ? <p className="empty">Log a workout to light up the body.</p> : null}
          </section>
          <section className="profile-section">
            <div className="section-head">
              <h2 className="section-label">Volume</h2>
              <span className="muted">By muscle</span>
            </div>
            {profile.week.map((item) => (
              <div className="bar-row" key={item.muscle_group}>
                <span>{muscleLabel(item.muscle_group)}</span>
                <div className="bar">
                  <span style={{ width: `${Math.max(2, (item.volume / maxVolume) * 100)}%` }} />
                </div>
                <span>{(item.volume / 1000).toFixed(1)}t</span>
              </div>
            ))}
            {profile.week.length === 0 ? <p className="empty">No sets logged this week.</p> : null}
          </section>
          <section className="profile-section">
            <div className="section-head">
              <h2 className="section-label">Personal records</h2>
              <span className="muted">Best set by estimated max</span>
            </div>
            {profile.records.map((record) => (
              <div className="record" key={record.name}>
                <div className="record-main">
                  <span>{record.name}</span>
                  <strong>{formatSet(record)}</strong>
                </div>
                <small>
                  #{record.rank} of {record.lifters} · {ordinal(record.percentile)} percentile
                </small>
              </div>
            ))}
            {profile.records.length === 0 ? <p className="empty">Records show up after your first set.</p> : null}
          </section>
        </>
      ) : null}
    </main>
  );
}
