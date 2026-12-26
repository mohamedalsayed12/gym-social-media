import { useEffect, useState } from "react";
import { api } from "../api.js";
import { ordinal, plural } from "../format.js";

export default function Communities() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [showForm, setShowForm] = useState(false);

  function load() {
    return api("/communities/")
      .then(setRows)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    let active = true;
    api("/communities/")
      .then((body) => {
        if (active) setRows(body);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function createCommunity(event) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await api("/communities/", { method: "POST", json: { name, description } });
      setName("");
      setDescription("");
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  async function toggle(community) {
    setError("");
    try {
      const path = `/communities/${encodeURIComponent(community.slug)}/join`;
      if (community.joined) {
        await api(path, { method: "DELETE" });
      } else {
        await api(path, { method: "POST" });
      }
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main>
      <h1 className="page-title">Communities</h1>
      <p className="muted">Join a group. Your rank there is only against its members.</p>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {rows === null && !error ? <p className="muted">Loading communities…</p> : null}
      {rows?.length === 0 ? <p className="empty">No communities yet. Create the first one.</p> : null}
      {(rows || []).map((community) => (
        <article className="card community" key={community.slug}>
          <strong>{community.name}</strong>
          {community.description ? <p className="muted">{community.description}</p> : null}
          <p className="muted">{plural(community.members, "member")}</p>
          {community.joined && community.percentile != null ? (
            <p className="community-rank">
              {ordinal(community.percentile)} percentile · #{community.rank} of {community.ranked_lifters}
            </p>
          ) : null}
          <button
            type="button"
            className="btn slim"
            onClick={() => toggle(community)}
            aria-label={`${community.joined ? "Leave" : "Join"} ${community.name}`}
          >
            {community.joined ? "Leave" : "Join"}
          </button>
        </article>
      ))}
      <button type="button" className="btn quiet" aria-expanded={showForm} onClick={() => setShowForm((open) => !open)}>
        {showForm ? "Cancel" : "New community"}
      </button>
      {showForm ? (
        <form onSubmit={createCommunity} className="card" style={{ marginTop: 12 }}>
          <label>
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Hyrox" required minLength={2} maxLength={40} />
          </label>
          <label>
            Description
            <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What you train" maxLength={200} />
          </label>
          <button className="btn" type="submit" disabled={pending}>
            {pending ? "Creating…" : "Create community"}
          </button>
        </form>
      ) : null}
    </main>
  );
}
