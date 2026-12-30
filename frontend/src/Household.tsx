import { app } from "./api";
import { Post, data, home, stamp, Empty } from "./shared";

type Invite = {
  id: number;
  name: string;
  by: string;
  email: string;
  expires: string;
  role: string;
  state: string;
};
export function SettingsPage() {
  const d = data as {
    profile: { first_name: string; last_name: string; email: string };
    prefs: { zone: string; payday: number };
    zones: string[];
    owner: boolean;
    services: string;
    heartbeat: string;
    deliveries: string[][];
    others: { id: number; name: string }[];
    invitations: Invite[];
    outgoing: Invite[];
  };
  return (
    <>
      <h1>{home ? "Settings" : "Welcome to HomePilot"}</h1>
      {!home && (
        <p>Create a household or accept an invitation to get started.</p>
      )}
      {d.invitations.map((i) => (
        <Post key={i.id} values={{ id: i.id }}>
          <span>
            {i.by} invited you to {i.name} as {i.role} · expires{" "}
            {stamp(i.expires)}
          </span>
          <button className="primary" name="action" value="accept">
            Join
          </button>
          <button name="action" value="decline">
            Decline
          </button>
        </Post>
      ))}
      <div className="columns">
        <section>
          <h2>My profile</h2>
          <p>{d.profile.email}</p>
          <Post style="stack" values={{ action: "profile" }}>
            <div className="fields">
              <label>
                First name
                <input name="first_name" defaultValue={d.profile.first_name} />
              </label>
              <label>
                Last name
                <input name="last_name" defaultValue={d.profile.last_name} />
              </label>
            </div>
            <label>
              Monthly payday (day of month)
              <input
                type="number"
                min={1}
                max={31}
                name="payday"
                required
                defaultValue={d.prefs.payday || 1}
              />
              <small>
                Overview and Planner use this day to show what’s due before you
                get paid.
              </small>
            </label>
            <label>
              Time zone
              <select name="zone" defaultValue={d.prefs.zone || "Asia/Kolkata"}>
                {d.zones.map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            <button className="primary">Save profile</button>
          </Post>
          <a className="line" href="/notifications/preferences/">
            Notification preferences →
          </a>
          <a className="line" href="/reset/">
            Reset password →
          </a>
        </section>
        <section>
          <h2>Households</h2>
          <Post values={{ action: "create" }}>
            <label>
              New household
              <input
                name="name"
                maxLength={150}
                required
                placeholder="Household name"
              />
            </label>
            <button className="primary">Create household</button>
          </Post>
          {home && (
            <>
              <a href="/household/">Manage members →</a>
              {d.owner ? (
                <>
                  <Post values={{ action: "rename" }}>
                    <label>
                      Current household
                      <input
                        name="name"
                        defaultValue={home}
                        required
                        maxLength={150}
                      />
                    </label>
                    <button>Rename</button>
                  </Post>
                  {d.outgoing.map((i) => (
                    <Post key={i.id} values={{ id: i.id, action: "revoke" }}>
                      <span>
                        {i.email} · {i.role} · {i.state}
                        <small>Expires {stamp(i.expires)}</small>
                      </span>
                      {i.state === "pending" && <button>Revoke</button>}
                    </Post>
                  ))}
                  {!!d.others.length && (
                    <details>
                      <summary>Transfer ownership</summary>
                      <p>
                        The selected member becomes an owner. Your role changes
                        to member.
                      </p>
                      <Post
                        values={{ action: "handoff" }}
                        confirm="Transfer ownership and step down to member?"
                      >
                        <label>
                          New owner
                          <select name="member">
                            {d.others.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button className="late">Transfer ownership</button>
                      </Post>
                    </details>
                  )}
                </>
              ) : (
                <Post
                  values={{ action: "leave" }}
                  confirm="Leave this household?"
                >
                  <button className="late">Leave household</button>
                </Post>
              )}
            </>
          )}
          <details>
            <summary>Service status</summary>
            <p>{d.services}</p>
            <p>Last check-in · {stamp(d.heartbeat)}</p>
            {d.deliveries.map(([c, s]) => (
              <p key={c}>
                {c} · {stamp(s)}
              </p>
            ))}
          </details>
        </section>
      </div>
    </>
  );
}
export function Members() {
  const d = data as {
    owner: boolean;
    people: {
      id: number;
      name: string;
      role: string;
      email: string;
      user_id: number;
      joined_at: string;
      founder: boolean;
    }[];
  };
  return (
    <>
      <h1>{home}</h1>
      <div className="columns">
        <section>
          <h2>Members · {d.people.length}</h2>
          <small>
            Members share the household’s bills. Owners can also manage access
            and budgets.
          </small>
          {d.people.map((p) => (
            <div className="line" key={p.id} style={{ gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                <i className="hp-avatar" aria-hidden="true">
                  {(p.name?.trim()?.charAt(0) || "M").toUpperCase()}
                </i>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ color: "var(--text-primary)" }}>
                    {p.name}
                    {p.user_id === app.uid ? " (you)" : ""}
                  </strong>
                  <small>
                    {p.email} · Joined {stamp(p.joined_at)}
                  </small>
                </div>
              </div>
              {d.owner ? (
                <details style={{ border: 0, padding: 0 }}>
                  <summary>
                    <span
                      className={`hp-badge ${
                        p.role === "OWNER" ? "hp-badge-upcoming" : "hp-badge-neutral"
                      }`}
                    >
                      {p.role === "OWNER" ? "Owner" : "Member"}
                    </span>
                  </summary>
                  <Post
                    url={"/household/members/" + p.id + "/change-role/"}
                    values={{ role: p.role === "OWNER" ? "MEMBER" : "OWNER" }}
                    confirm={"Change the role of " + p.name + "?"}
                  >
                    <button>
                      {p.role === "OWNER" ? "Make member" : "Make owner"}
                    </button>
                  </Post>
                  {!p.founder && (
                    <Post
                      url={"/household/members/" + p.id + "/remove/"}
                      confirm={"Remove " + p.name + " from this household?"}
                    >
                      <button className="late">Remove</button>
                    </Post>
                  )}
                </details>
              ) : (
                <span
                  className={`hp-badge ${
                    p.role === "OWNER" ? "hp-badge-upcoming" : "hp-badge-neutral"
                  }`}
                >
                  {p.role === "OWNER" ? "Owner" : "Member"}
                </span>
              )}
            </div>
          ))}
        </section>
        <section>
          {d.owner ? (
            <>
              <h2>Invite someone</h2>
              <p>
                Invitations appear in the recipient’s settings for seven days.
              </p>
              <Post style="stack">
                <label>
                  Username or email
                  <input required name="username_or_email" />
                </label>
                <label>
                  Role
                  <select name="role">
                    <option value="MEMBER">Member</option>
                    <option value="OWNER">Owner</option>
                  </select>
                </label>
                <button className="primary">Invite member</button>
              </Post>
            </>
          ) : (
            <Empty>An owner can invite new members.</Empty>
          )}
          <a className="line" href="/settings/">
            Household settings →
          </a>
        </section>
      </div>
    </>
  );
}
