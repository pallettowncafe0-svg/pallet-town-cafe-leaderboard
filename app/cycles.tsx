"use client";
import { useState } from "react";
import { navigation, type Competition } from "@/lib/competition";

export function CycleView({ cycle, structure, categories, view, selectedBoard, navigate, choose, admin, edit, renderHall, renderBoard }: any) {
  const boards=categories.filter((board:any)=>board.cycleId===cycle.id);
  const group=structure.groups.find((item:any)=>item.id===(view.startsWith("season:")?view.slice(7):selectedBoard?.groupId));
  const sections=[...boards.filter((board:any)=>!board.groupId).map((board:any)=>({id:board.id,name:board.displayName||board.name,order:board.sortOrder,board})),...structure.groups.filter((item:any)=>item.cycleId===cycle.id).map((item:any)=>({...item,id:`season:${item.id}`}))].sort((a:any,b:any)=>a.order-b.order);
  return <section className="cycle-view">
    <div className="section-head"><div><p className="eyebrow">COMPETITION CYCLE</p><h2>{cycle.name}</h2><p className="muted cycle-status">{cycle.id===structure.currentCycleId?"Current active cycle · shown in the main Hall of Fame.":"Archived cycle · standings and results are preserved."}{cycle.locked?" Locked for editing.":""}</p></div>{admin&&<button className="button secondary" onClick={()=>edit(cycle.id)}>Edit Cycle</button>}</div>
    <nav className="cycle-tabs" aria-label={`${cycle.name} boards`}><button className={view===`cycle:${cycle.id}`?"active":""} aria-current={view===`cycle:${cycle.id}`?"page":undefined} onClick={()=>navigate(`cycle:${cycle.id}`)}>Hall of Fame</button>{sections.map((section:any)=><button key={section.id} className={(section.board?selectedBoard?.id===section.id:group&&section.id===`season:${group.id}`)?"active":""} onClick={()=>section.board?choose(section.board):navigate(section.id)}>{section.name}</button>)}</nav>
    {group&&<><h3>{group.name}</h3><nav className="cycle-tabs division-tabs" aria-label={`${group.name} divisions`}>{boards.filter((board:any)=>board.groupId===group.id).sort((a:any,b:any)=>a.sortOrder-b.sortOrder).map((board:any)=><button key={board.id} className={selectedBoard?.id===board.id?"active":""} aria-current={selectedBoard?.id===board.id?"page":undefined} onClick={()=>choose(board)}>{board.displayName||board.name}</button>)}</nav></>}
    {selectedBoard?renderBoard(selectedBoard):group?<SeasonView group={group} categories={categories} choose={choose}/>:renderHall(cycle.players,`${cycle.name} · Hall of Fame`,"CYCLE POINTS")}
  </section>;
}

export function CycleEditor({ cycle, state, close, saved }: any) {
  const [cycleName,setCycleName]=useState(cycle.name),[active,setActive]=useState(cycle.id===state.currentCycleId);
  const others=state.cycles.filter((item:any)=>item.id!==cycle.id);
  const [replacement,setReplacement]=useState(others[0]?.id||""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const current=cycle.id===state.currentCycleId;
  async function save(action:string){
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/admin/competition",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,payload:{id:cycle.id,name:cycleName,active,replacementCycleId:replacement}})});
      const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not save cycle.");
      await saved(action==="cycle.delete");close();
    }catch(error){setError(error instanceof Error?error.message:"Could not save cycle.");}finally{setBusy(false);}
  }
  return <div className="modal"><form role="dialog" aria-modal="true" aria-labelledby="edit-cycle-heading" onSubmit={event=>{event.preventDefault();void save("cycle.update");}}><h2 id="edit-cycle-heading">Edit Cycle</h2><fieldset disabled={busy} className="cycle-editor-fields"><label>Cycle name<input autoFocus value={cycleName} onChange={event=>setCycleName(event.target.value)} required maxLength={100}/></label><label className="loading-blend-control"><input type="checkbox" checked={active} disabled={current&&!others.length} onChange={event=>setActive(event.target.checked)}/>Current active cycle</label><p>The top Hall of Fame shows the active cycle's standings. Switching cycles preserves each cycle's points and all lifetime totals.</p>{current&&others.length>0&&<label>Replacement active cycle (if deactivating or deleting)<select value={replacement} onChange={event=>setReplacement(event.target.value)} required>{others.map((item:any)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}<button className="button" disabled={busy}>Save Cycle</button><button type="button" className="link" onClick={close}>Cancel</button><hr/><p>Deleting a cycle moves its boards to separate sections. Players, images, match history and lifetime points stay saved.</p><button type="button" className="danger" disabled={busy||!others.length} onClick={()=>{if(confirm(`Delete ${cycle.name}? Its boards will become separate sections. Images, history and lifetime points will be preserved.`))void save("cycle.delete");}}>Delete Cycle</button>{!others.length&&<p>Create another cycle before deleting this last cycle.</p>}</fieldset>{busy&&<p role="status">Saving…</p>}{error&&<p role="alert">{error}</p>}</form></div>;
}

export function SeasonView({ group, categories, choose }: any) {
  const divisions=categories.filter((board:any)=>board.groupId===group.id&&board.cycleId===group.cycleId).sort((a:any,b:any)=>a.sortOrder-b.sortOrder);
  return <section><div className="section-head"><div><p className="eyebrow">DRAFT LEAGUE SEASON</p><h2>{group.name}</h2><p className="muted">Choose a division from the season dropdown or below.</p></div></div><div className="cards categories">{divisions.map((board:any)=><button key={board.id} className="category-card" onClick={()=>choose(board)}><i>DIVISION</i><strong>{board.displayName||board.name}</strong><b>{board.records?.length||0} competitors</b></button>)}</div></section>;
}

export function BoardPlacement({ state, board }: { state: Competition; board?: any }) {
  const [cycleId,setCycleId]=useState<string>(board?board.cycleId||"":state.currentCycleId);
  const [groupId,setGroupId]=useState<string>(board?.groupId||"");
  const groups=state.groups.filter(group=>group.cycleId===cycleId);
  return <><label className="field-label">Cycle<select name="cycleId" value={cycleId} onChange={event=>{setCycleId(event.target.value);setGroupId("");}}><option value="">None — separate section</option>{state.cycles.map(cycle=><option key={cycle.id} value={cycle.id}>{cycle.name}{cycle.locked?" (locked)":cycle.id!==state.currentCycleId?" (archived)":""}</option>)}</select></label><label className="field-label">Season / subsection<select name="groupId" value={groupId} disabled={!cycleId} onChange={event=>setGroupId(event.target.value)}><option value="">None — directly under {cycleId?"the cycle":"Explore"}</option>{groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label><p className="muted">None places this board alongside the cycles. Its board points stay outside cycle standings and still count toward lifetime totals. Boards with archived results keep their original cycle.</p></>;
}

function OrderArrow({direction}:{direction:"up"|"down"}) {
  return <svg className="order-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={direction==="up"?"M12 20V4m-7 7 7-7 7 7":"M12 4v16m-7-7 7 7 7-7"}/></svg>;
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
    <p className="muted">Cycle totals include their assigned boards and general awards. Boards set to None remain independent. The main Hall of Fame shows only the current active cycle. Locking preserves its standings and prevents edits. Archived boards remain read-only.</p>
    {!initialized && <button className="button" disabled={busy} onClick={() => void change("initialize")}>Set Up Cycle 1 & Season 2</button>}
    <fieldset disabled={busy}>
      {state.cycles.map(cycle => <article className="cycle-setting" key={cycle.id}><form key={`${cycle.id}:${cycle.name}`} onSubmit={event => { event.preventDefault(); void change("cycle.rename", { id: cycle.id, name: new FormData(event.currentTarget).get("name") }); }}><label>Cycle name<input name="name" defaultValue={cycle.name} required maxLength={100}/></label><button className="button secondary">Rename</button></form><p>{cycle.id === state.currentCycleId ? "Current cycle" : "Archived cycle"} · {cycle.locked ? "Locked" : "Unlocked"}</p><button type="button" className="button secondary" onClick={() => void change("cycle.lock", { id: cycle.id, locked: !cycle.locked })}>{cycle.locked ? "Unlock Cycle" : "Lock Cycle"}</button>
        <details><summary>Arrange board / season tabs</summary>{[
          ...categories.filter(board=>board.cycleId===cycle.id&&!board.groupId).map(board=>({id:board.id,name:board.displayName,order:board.sortOrder})),
          ...state.groups.filter(group=>group.cycleId===cycle.id).map(group=>({...group,id:`group:${group.id}`}))
        ].sort((a,b)=>a.order-b.order).map((section,index,sections)=><div className="tab-sort-row" key={section.id}><span>{section.name}</span><button type="button" aria-label={`Move ${section.name} up`} disabled={index===0} onClick={()=>reorder(sections.map(section=>section.id),index,-1,"sections.order")}><OrderArrow direction="up"/></button><button type="button" aria-label={`Move ${section.name} down`} disabled={index===sections.length-1} onClick={()=>reorder(sections.map(section=>section.id),index,1,"sections.order")}><OrderArrow direction="down"/></button></div>)}</details><details><summary>Arrange division / board order</summary>{categories.filter(board => board.cycleId === cycle.id).sort((a, b) => a.sortOrder - b.sortOrder).map((board, index, boards) => <div className="tab-sort-row" key={board.id}><span>{board.displayName}</span><button type="button" aria-label={`Move ${board.displayName} up`} disabled={index === 0} onClick={() => reorder(boards.map(board => board.id), index, -1, "boards.order")}><OrderArrow direction="up"/></button><button type="button" aria-label={`Move ${board.displayName} down`} disabled={index === boards.length - 1} onClick={() => reorder(boards.map(board => board.id), index, 1, "boards.order")}><OrderArrow direction="down"/></button></div>)}</details>
      </article>)}
      <h4>Open a New Cycle</h4><form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); if (!confirm("Save the current cycle's final standings and open a new cycle with zero cycle points? Lifetime points and all previous results will stay saved.")) return; void change("cycle.create", { name: form.get("name"), lockPrevious: form.get("lockPrevious") === "on" }); }}><input name="name" placeholder="Cycle 2" required maxLength={100}/><label className="loading-blend-control"><input name="lockPrevious" type="checkbox" defaultChecked/>Lock the previous cycle to preserve its final standings</label><button className="button">Save Current Cycle & Open New Cycle</button></form>
      <h4>Seasons / Division Groups</h4>{state.groups.map(group => <form key={`${group.id}:${group.name}`} onSubmit={event => { event.preventDefault(); void change("group.rename", { id: group.id, name: new FormData(event.currentTarget).get("name") }); }}><input aria-label="Season name" name="name" defaultValue={group.name} required/><button className="button secondary">Rename Season</button></form>)}
      <form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); void change("group.create", { name: form.get("name"), divisions: form.get("divisions") }); }}><p className="muted">Create a season with division boards in the current unlocked cycle.</p><input name="name" placeholder="Draft League · Season 3" required/><textarea name="divisions" placeholder="Division names, one per line" required/><button className="button">Create Season & Divisions</button></form>
      <h4>Arrange Main Tabs</h4>{tabs.map((tab, index) => <div className="tab-sort-row" key={tab.id}><span>{tab.label}</span><button type="button" aria-label={`Move ${tab.label} up`} disabled={index === 0} onClick={() => reorder(tabs.map(tab => tab.id), index, -1, "tabs.order")}><OrderArrow direction="up"/></button><button type="button" aria-label={`Move ${tab.label} down`} disabled={index === tabs.length - 1} onClick={() => reorder(tabs.map(tab => tab.id), index, 1, "tabs.order")}><OrderArrow direction="down"/></button></div>)}
    </fieldset>{busy && <p role="status">Saving…</p>}{error && <p role="alert" className="import-error">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>;
}
