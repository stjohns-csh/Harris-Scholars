import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Button } from "../components/Button";
import { supabase } from "../lib/supabase";
import { DownIcon, RemoveIcon, UpIcon } from "./icons";
import { Progress } from "./Progress";
import { BRING_SIZE, LIST_SIZE } from "./rubric";
import { ReviewShell, reviewName } from "./RequireReviewer";
import { useMyApplications, useMyRanks, useMyScores, useReviewTarget } from "./useReview";

interface Pick {
  id: string;
  bring: boolean;
}

const trackName = (t: string) => (t === "academic" ? "Academic track" : "Vocational track");

/** Round one hand-in: up to nine names in order, and up to six of them to bring to the meeting. One list for each track. */
export function ReviewPicks() {
  const { profile } = useAuth();
  const { round, qs } = useReviewTarget();
  const { apps, loading: appsLoading } = useMyApplications();
  const { scores, loading: scoresLoading } = useMyScores();
  const { ranks, loading: ranksLoading, reload } = useMyRanks();
  const [picks, setPicks] = useState<Record<string, Pick[]>>({});
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const tracks = useMemo(() => Array.from(new Set(apps.map((a) => a.track))).sort(), [apps]);
  const ready = !appsLoading && !scoresLoading && !ranksLoading;

  const saved = useMemo(() => {
    const out: Record<string, Pick[]> = {};
    for (const t of tracks) {
      out[t] = ranks
        .filter((r) => r.track === t)
        .sort((a, b) => a.position - b.position)
        .map((r) => ({ id: r.application_id, bring: r.preferred }));
    }
    return out;
  }, [tracks, ranks]);

  useEffect(() => {
    if (ready) setPicks(saved);
  }, [ready, saved]);

  const track = active && (tracks as string[]).includes(active) ? active : tracks[0];

  function move(index: number, delta: number) {
    if (!track) return;
    const list = [...(picks[track] ?? [])];
    const j = index + delta;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    setPicks({ ...picks, [track]: list });
    setMessage(null);
  }
  function setList(list: Pick[]) {
    if (!track) return;
    setPicks({ ...picks, [track]: list });
    setMessage(null);
  }

  async function save() {
    if (!profile || !track) return;
    setBusy(true);
    setMessage(null);
    const list = picks[track] ?? [];
    const del = await supabase.from("rankings").delete().eq("reviewer_id", profile.id).eq("round", round).eq("track", track);
    if (del.error) {
      setBusy(false);
      setMessage({ text: "We could not save your list. Please try again in a moment.", ok: false });
      return;
    }
    if (list.length > 0) {
      const first = apps.find((a) => a.id === list[0].id);
      const ins = await supabase.from("rankings").insert(
        list.map((p, i) => ({
          cycle_id: first?.cycle_id,
          track,
          round,
          reviewer_id: profile.id,
          application_id: p.id,
          position: i + 1,
          preferred: p.bring,
        })),
      );
      if (ins.error) {
        setBusy(false);
        setMessage({ text: "We could not save your list. Please try again in a moment.", ok: false });
        return;
      }
    }
    await reload();
    setBusy(false);
    setMessage({ text: "Your list is saved. You can change it until the chair closes this round.", ok: true });
  }

  const list = track ? picks[track] ?? [] : [];
  const inList = new Set(list.map((p) => p.id));
  const scored = track
    ? apps
        .filter((a) => a.track === track && scores[a.id]?.submitted_at && !inList.has(a.id))
        .sort((a, b) => (scores[b.id]?.total ?? 0) - (scores[a.id]?.total ?? 0))
    : [];
  const unscored = track ? apps.filter((a) => a.track === track && !scores[a.id]?.submitted_at).length : 0;
  const bringCount = list.filter((p) => p.bring).length;
  const dirty = track ? JSON.stringify(list) !== JSON.stringify(saved[track] ?? []) : false;

  return (
    <ReviewShell>
      <h1>My top picks</h1>
      <p>
        Choose up to {LIST_SIZE} names from the applications you have scored, best first. Then tick up to {BRING_SIZE} to bring to the committee meeting.
      </p>
      {!ready && <p role="status">One moment…</p>}
      {ready && apps.length === 0 && <p>No applications have been assigned to you yet.</p>}
      {ready && track && (
        <>
          {tracks.length > 1 && (
            <div className="chips" role="group" aria-label="Track">
              {tracks.map((t) => (
                <button key={t} type="button" className="chip" aria-pressed={t === track} onClick={() => { setActive(t); setMessage(null); }}>
                  {trackName(t)}
                </button>
              ))}
            </div>
          )}
          <div className="card meters">
            <Progress done={list.length} total={LIST_SIZE} label={`${list.length} of ${LIST_SIZE} chosen`} />
            <Progress done={bringCount} total={BRING_SIZE} label={`${bringCount} of ${BRING_SIZE} to bring`} />
          </div>

          <section className="card stack" aria-label="Your list">
            <h2 style={{ margin: 0 }}>Your list, best first</h2>
            {list.length === 0 && <p>You have not chosen anyone yet.</p>}
            <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {list.map((p, i) => {
                const a = apps.find((x) => x.id === p.id);
                if (!a) return null;
                const nm = reviewName(a);
                return (
                  <li key={p.id} className="review-row">
                    <div className="rank-num" aria-hidden="true">
                      {i + 1}
                    </div>
                    <div className="name">
                      <span className="sr-only">Number {i + 1}: </span>
                      <Link to={`/review/${a.id}${qs()}`}>{nm}</Link>
                      <div className="hint">Score {scores[a.id]?.total ?? "not yet"}</div>
                    </div>
                    <label className="check-line">
                      <input
                        type="checkbox"
                        role="switch"
                        className="switch"
                        checked={p.bring}
                        disabled={!p.bring && bringCount >= BRING_SIZE}
                        onChange={(e) => setList(list.map((x) => (x.id === p.id ? { ...x, bring: e.target.checked } : x)))}
                      />
                      <span>Bring to the meeting: {p.bring ? "Yes" : "No"}</span>
                    </label>
                    <div className="row">
                      <button type="button" className="icon-btn" aria-label={`Move ${nm} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                        <UpIcon />
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Move ${nm} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                        <DownIcon />
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Remove ${nm} from my list`} onClick={() => setList(list.filter((x) => x.id !== p.id))}>
                        <RemoveIcon />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="card stack" aria-label="Scored applications you can add">
            <h2 style={{ margin: 0 }}>Scored and not yet on your list</h2>
            {scored.length === 0 && <p>{list.length > 0 ? "Everyone you have scored is already on your list." : "Submit a score for an application and it will appear here."}</p>}
            <div>
              {scored.map((a) => (
                <div key={a.id} className="review-row">
                  <div className="name">
                    <Link to={`/review/${a.id}${qs()}`}>{reviewName(a)}</Link> <span className="hint">Score {scores[a.id]?.total ?? 0}</span>
                  </div>
                  <Button variant="secondary" disabled={list.length >= LIST_SIZE} onClick={() => setList([...list, { id: a.id, bring: false }])}>
                    Add to my list
                  </Button>
                </div>
              ))}
            </div>
            {unscored > 0 && (
              <p className="hint">
                {unscored} {unscored === 1 ? "application is" : "applications are"} not scored yet and cannot be added.
              </p>
            )}
          </section>

          <div className="action-bar">
            <div className="grow" role="status">
              {message ? (
                <strong style={message.ok ? undefined : { color: "var(--alert-fg)" }}>{message.text}</strong>
              ) : dirty ? (
                <>
                  <strong>You have unsaved changes</strong>
                  <br />
                  <span className="hint">You can keep changing your list until the chair closes the round.</span>
                </>
              ) : (
                <span className="hint">Your {trackName(track).toLowerCase()} list is saved.</span>
              )}
            </div>
            <Button disabled={busy || !dirty} onClick={() => void save()}>
              Save my list
            </Button>
          </div>
        </>
      )}
    </ReviewShell>
  );
}
