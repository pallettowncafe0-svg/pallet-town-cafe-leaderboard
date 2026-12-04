"use client";
import { useState } from "react";
import { navigation, type Competition } from "@/lib/competition";

export function CycleView({ cycle, structure, renderHall }: any) {
  return <div className="cycle-view"><p className="muted cycle-status">{cycle.locked ? "Locked · excluded from the main Hall of Fame. Lifetime points and all results are preserved." : cycle.id !== structure.currentCycleId ? "Archived · included in the main Hall of Fame until locked." : "Current cycle · points count toward the main Hall of Fame."}</p>{renderHall(cycle.players, `${cycle.name} · Hall of Fame`, "CYCLE POINTS")}<p className="muted">Open a board or expand a season from this cycle's dropdown.</p></div>;
}

export function SeasonView({ group, categories, choose }: any) {
  const divisions=categories.filter((board:any)=>board.groupId===group.id&&board.cycleId===group.cycleId).sort((a:any,b:any)=>a.sortOrder-b.sortOrder);
  return <section><div className="section-head"><div><p className="eyebrow">DRAFT LEAGUE SEASON</p><h2>{group.name}</h2><p className="muted">Choose a division from the season dropdown or below.</p></div></div><div className="cards categories">{divisions.map((board:any)=><button key={board.id} className="category-card" onClick={()=>choose(board)}><i>DIVISION</i><strong>{board.displayName||board.name}</strong><b>{board.records?.length||0} competitors</b></button>)}</div></section>;
}

export function BoardPlacement({ state, board }: { state: Competition; board?: any }) {
  const [cycleId,setCycleId]=useState<string>(board?board.cycleId||"":state.currentCycleId);
  const [groupId,setGroupId]=useState<string>(board?.groupId||"");
  const groups=state.groups.filter(group=>group.cycleId===cycleId);
  return <><label className="field-label">Cycle<select name="cycleId" value={cycleId} onChange={event=>{setCycleId(event.target.value);setGroupId("");}}><option value="">None — separate section</option>{state.cycles.map(cycle=><option key={cycle.id} value={cycle.id}>{cycle.name}{cycle.locked?" (locked)":cycle.id!==state.currentCycleId?" (archived)":""}</option>)}</select></label><label className="field-label">Season / subsection<select name="groupId" value={groupId} disabled={!cycleId} onChange={event=>setGroupId(event.target.value)}><option value="">None — directly under {cycleId?"the cycle":"Explore"}</option>{groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label><p className="muted">None places this board alongside the cycles. Its board points stay outside cycle standings and still count toward Hall of Fame and lifetime totals. Boards with archived results keep their original cycle.</p></>;
}

export function CompetitionControls({ state, categories, initialized, reload }: { state: Competition; categories: any[]; initialized: boolean; reload: () => Promise<any> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  async function change(action: string, payload: any = {}) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/competition", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, payload }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await reload(); setNotice("Competition settings saved.");
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save settings."); }
    finally { setBusy(false); }
  }
  const tabs = navigation(state);
  function reorder(ids: string[], index: number, direction: number, action: string) {
    const next = [...ids]; [next[index], next[index + direction]] = [next[index + direction], next[index]];
    void change(action, { ids: next });
  }
  return <section className="competition-controls"><h3>Cycles, Seasons & Tabs</h3>
    <p className="muted">Cycle totals include their assigned boards and general awards. Boards set to None remain independent. Locking a cycle removes its points from the main Hall of Fame while keeping its own standings, boards and lifetime totals. Archived boards remain read-only.</p>
    {!initialized && <button className="button" disabled={busy} onClick={() => void change("initialize")}>Set Up Cycle 1 & Season 2</button>}
    <fieldset disabled={busy}>
      {state.cycles.map(cycle => <article className="cycle-setting" key={cycle.id}><form key={`${cycle.id}:${cycle.name}`} onSubmit={event => { event.preventDefault(); void change("cycle.rename", { id: cycle.id, name: new FormData(event.currentTarget).get("name") }); }}><label>Cycle name<input name="name" defaultValue={cycle.name} required maxLength={100}/></label><button className="button secondary">Rename</button></form><p>{cycle.id === state.currentCycleId ? "Current cycle" : "Archived cycle"} · {cycle.locked ? "Locked" : "Included in Hall of Fame"}</p><button type="button" className="button secondary" onClick={() => void change("cycle.lock", { id: cycle.id, locked: !cycle.locked })}>{cycle.locked ? "Unlock / Include in Hall of Fame" : "Lock / Exclude from Hall of Fame"}</button>
        <details><summary>Arrange board / season tabs</summary>{[
          ...categories.filter(board=>board.cycleId===cycle.id&&!board.groupId).map(board=>({id:board.id,name:board.displayName,order:board.sortOrder})),
          ...state.groups.filter(group=>group.cycleId===cycle.id).map(group=>({...group,id:`group:${group.id}`}))
        ].sort((a,b)=>a.order-b.order).map((section,index,sections)=><div className="tab-sort-row" key={section.id}><span>{section.name}</span><button type="button" disabled={index===0} onClick={()=>reorder(sections.map(section=>section.id),index,-1,"sections.order")}>↑</button><button type="button" disabled={index===sections.length-1} onClick={()=>reorder(sections.map(section=>section.id),index,1,"sections.order")}>↓</button></div>)}</details><details><summary>Arrange division / board order</summary>{categories.filter(board => board.cycleId === cycle.id).sort((a, b) => a.sortOrder - b.sortOrder).map((board, index, boards) => <div className="tab-sort-row" key={board.id}><span>{board.displayName}</span><button type="button" aria-label={`Move ${board.displayName} up`} disabled={index === 0} onClick={() => reorder(boards.map(board => board.id), index, -1, "boards.order")}>↑</button><button type="button" aria-label={`Move ${board.displayName} down`} disabled={index === boards.length - 1} onClick={() => reorder(boards.map(board => board.id), index, 1, "boards.order")}>↓</button></div>)}</details>
      </article>)}
      <h4>Open a New Cycle</h4><form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); if (!confirm("Save the current cycle's final standings and open a new cycle with zero cycle points? Lifetime points and all previous results will stay saved.")) return; void change("cycle.create", { name: form.get("name"), lockPrevious: form.get("lockPrevious") === "on" }); }}><input name="name" placeholder="Cycle 2" required maxLength={100}/><label className="loading-blend-control"><input name="lockPrevious" type="checkbox" defaultChecked/>Lock the previous cycle so its points leave the main Hall of Fame</label><button className="button">Save Current Cycle & Open New Cycle</button></form>
      <h4>Seasons / Division Groups</h4>{state.groups.map(group => <form key={`${group.id}:${group.name}`} onSubmit={event => { event.preventDefault(); void change("group.rename", { id: group.id, name: new FormData(event.currentTarget).get("name") }); }}><input aria-label="Season name" name="name" defaultValue={group.name} required/><button className="button secondary">Rename Season</button></form>)}
      <form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); void change("group.create", { name: form.get("name"), divisions: form.get("divisions") }); }}><p className="muted">Create a season with division boards in the current unlocked cycle.</p><input name="name" placeholder="Draft League · Season 3" required/><textarea name="divisions" placeholder="Division names, one per line" required/><button className="button">Create Season & Divisions</button></form>
      <h4>Arrange Main Tabs</h4>{tabs.map((tab, index) => <div className="tab-sort-row" key={tab.id}><span>{tab.label}</span><button type="button" aria-label={`Move ${tab.label} up`} disabled={index === 0} onClick={() => reorder(tabs.map(tab => tab.id), index, -1, "tabs.order")}>↑</button><button type="button" aria-label={`Move ${tab.label} down`} disabled={index === tabs.length - 1} onClick={() => reorder(tabs.map(tab => tab.id), index, 1, "tabs.order")}>↓</button></div>)}
    </fieldset>{busy && <p role="status">Saving…</p>}{error && <p role="alert" className="import-error">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>;
}
