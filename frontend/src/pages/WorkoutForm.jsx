import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, getToken, localInputValue, toIso, uploadWorkoutPhoto } from "../api.js";
import { formatClock, formatSet, muscleLabel, topSet } from "../format.js";
import { userIdFromToken } from "../token.js";

const MUSCLE_GROUPS = ["chest", "back", "shoulders", "arms", "legs", "core", "full_body"];

function emptySet() {
  return { reps: "", weight: "", done: false };
}

function emptyExercise() {
  return { name: "", muscle_group: "", sets: [emptySet()] };
}

function bestLine(exercise) {
  const sets = exercise.sets
    .map((set) => ({ weight: Number(set.weight), reps: Number(set.reps) }))
    .filter((set) => Number.isFinite(set.weight) && set.weight >= 0 && Number.isInteger(set.reps) && set.reps > 0);
  if (sets.length === 0) return "No sets logged yet";
  return `Best: ${formatSet(topSet(sets))}`;
}

export default function WorkoutForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [savedId, setSavedId] = useState(null);
  const workoutId = id || savedId;
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [performedAt, setPerformedAt] = useState(localInputValue());
  const [exercises, setExercises] = useState([emptyExercise()]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [photo, setPhoto] = useState(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const cameraRef = useRef(null);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    api(`/workouts/${id}`)
      .then((workout) => {
        if (!active) return;
        const me = userIdFromToken(getToken());
        if (me != null && workout.owner.id !== me) {
          navigate(`/workouts/${workout.id}`, { replace: true });
          return;
        }
        setName(workout.notes || "");
        setVisibility(workout.visibility);
        setPerformedAt(localInputValue(new Date(workout.performed_at)));
        setExercises(
          workout.exercises.map((exercise) => ({
            name: exercise.name,
            muscle_group: exercise.muscle_group,
            sets: exercise.sets.map((set) => ({
              reps: String(set.reps),
              weight: String(set.weight),
              done: true,
            })),
          })),
        );
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [id, navigate]);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  function updateExercise(index, patch) {
    setExercises((current) => current.map((exercise, exerciseIndex) => (exerciseIndex === index ? { ...exercise, ...patch } : exercise)));
  }

  function updateSet(exerciseIndex, setIndex, patch) {
    setExercises((current) =>
      current.map((exercise, index) => {
        if (index !== exerciseIndex) return exercise;
        return {
          ...exercise,
          sets: exercise.sets.map((set, currentIndex) => (currentIndex === setIndex ? { ...set, ...patch } : set)),
        };
      }),
    );
  }

  function close() {
    if (dirty && !window.confirm(workoutId ? "Discard your changes?" : "Discard this workout?")) return;
    navigate("/");
  }

  async function finish() {
    const cleaned = exercises
      .map((exercise) => ({
        name: exercise.name.trim(),
        muscle_group: exercise.muscle_group || "full_body",
        sets: exercise.sets
          .filter((set) => set.reps !== "" && set.weight !== "")
          .map((set) => ({ reps: Number(set.reps), weight: Number(set.weight) })),
      }))
      .filter((exercise) => exercise.name && exercise.sets.length > 0);

    if (!name.trim()) {
      setError("Name the session.");
      return;
    }
    if (cleaned.length === 0) {
      setError("Log at least one set with reps and weight.");
      return;
    }
    const invalid = cleaned.some((exercise) =>
      exercise.sets.some((set) => !Number.isInteger(set.reps) || set.reps < 1 || set.reps > 100 || Number.isNaN(set.weight) || set.weight < 0),
    );
    if (invalid) {
      setError("Reps are 1–100. Weight is 0 kg or more.");
      return;
    }

    setPending(true);
    setError("");
    const body = {
      notes: name.trim(),
      performed_at: toIso(performedAt),
      visibility,
      exercises: cleaned,
    };
    try {
      const saved = workoutId
        ? await api(`/workouts/${workoutId}`, { method: "PATCH", json: body })
        : await api("/workouts/", { method: "POST", json: body });
      setSavedId(saved.id);
      setDirty(false);
      if (photo) {
        try {
          await uploadWorkoutPhoto(saved.id, photo);
        } catch (err) {
          setError(`Session saved, but the photo did not upload. ${err.message}`);
          return;
        }
      }
      navigate(`/workouts/${saved.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <main onChange={() => setDirty(true)}>
      <div className="logger-head">
        <div className="logger-top">
          <button type="button" className="icon-btn" onClick={close} disabled={pending} aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </button>
          {id ? (
            <strong>Edit workout</strong>
          ) : (
            <div className="elapsed">
              <span>Elapsed</span>
              <strong>{formatClock(elapsed)}</strong>
            </div>
          )}
          <button type="button" className="finish" onClick={finish} disabled={pending}>
            {pending ? "Saving…" : id ? "Save" : "Finish"}
          </button>
        </div>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <label>
        Workout name
        <input className="name-input" value={name} placeholder="Push Day" onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        Who can see it
        <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
          <option value="public">Public</option>
          <option value="followers">Followers</option>
          <option value="private">Private</option>
        </select>
      </label>
      {exercises.map((exercise, exerciseIndex) => (
        <section className="card" key={exerciseIndex}>
          <label>
            Exercise
            <input
              className="name-input small"
              value={exercise.name}
              placeholder="Bench press"
              onChange={(event) => updateExercise(exerciseIndex, { name: event.target.value })}
            />
          </label>
          <select
            aria-label="Muscle group"
            value={exercise.muscle_group}
            onChange={(event) => updateExercise(exerciseIndex, { muscle_group: event.target.value })}
          >
            <option value="">Muscle group</option>
            {MUSCLE_GROUPS.map((group) => (
              <option key={group} value={group}>
                {muscleLabel(group)}
              </option>
            ))}
          </select>
          <p className="muted">{bestLine(exercise)}</p>
          {exercise.sets.length > 0 ? (
            <table className="set-table">
              <thead>
                <tr>
                  <th>Set</th>
                  <th>kg</th>
                  <th>Reps</th>
                  <th>Done</th>
                </tr>
              </thead>
              <tbody>
                {exercise.sets.map((set, setIndex) => (
                  <tr key={setIndex}>
                    <td>{setIndex + 1}</td>
                    <td>
                      <input
                        inputMode="decimal"
                        aria-label={`Set ${setIndex + 1} weight in kg`}
                        value={set.weight}
                        onChange={(event) => updateSet(exerciseIndex, setIndex, { weight: event.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        inputMode="numeric"
                        aria-label={`Set ${setIndex + 1} reps`}
                        value={set.reps}
                        onChange={(event) => updateSet(exerciseIndex, setIndex, { reps: event.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        className="check"
                        type="checkbox"
                        aria-label={`Set ${setIndex + 1} done`}
                        checked={set.done}
                        onChange={(event) => updateSet(exerciseIndex, setIndex, { done: event.target.checked })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">No sets logged yet</p>
          )}
          <button
            type="button"
            className="linkish"
            onClick={() => updateExercise(exerciseIndex, { sets: [...exercise.sets, emptySet()] })}
          >
            + Add set
          </button>
        </section>
      ))}
      <button type="button" className="btn quiet" onClick={() => setExercises((current) => [...current, emptyExercise()])}>
        + Add exercise
      </button>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0] || null;
          setPhoto(file);
          setPhotoUrl((current) => {
            if (current) URL.revokeObjectURL(current);
            return file ? URL.createObjectURL(file) : "";
          });
        }}
      />
      <button type="button" className="linkish" onClick={() => cameraRef.current?.click()}>
        + Add photo
      </button>
      {photoUrl ? <img className="post-photo" src={photoUrl} alt="Workout photo" /> : null}
    </main>
  );
}
