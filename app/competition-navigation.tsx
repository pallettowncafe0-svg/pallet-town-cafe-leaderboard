"use client";
import { useEffect, useRef, useState } from "react";
import { navigation, type Competition } from "@/lib/competition";

export default function CompetitionNavigation({ structure, categories, view, selectedBoardId, onNavigate, onBoard, onSelect, variant = "sidebar" }: { structure: Competition; categories: any[]; view: string; selectedBoardId?: string; onNavigate: (id: string) => void; onBoard: (board: any) => void; onSelect?: () => void; variant?: "sidebar" | "header" | "mobile" }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const root=useRef<HTMLElement>(null);
  const closeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const cancelClose=()=>{if(closeTimer.current){clearTimeout(closeTimer.current);closeTimer.current=null;}};
  const close=()=>{cancelClose();setExpanded({});};
  const hoverCycle=(id:string)=>{if(variant!=="header")return;cancelClose();setExpanded(previous=>previous[id]?previous:{[id]:true});};
  const leaveCycle=()=>{if(variant!=="header")return;cancelClose();closeTimer.current=setTimeout(()=>setExpanded({}),180);};
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))close();};
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")close();};
    document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
    return()=>{cancelClose();document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  },[]);
  useEffect(() => {
    if (variant === "header") return;
    const board = categories.find(board => board.id === selectedBoardId);
    const group = structure.groups.find(group => `season:${group.id}` === view);
    const cycleId = view.startsWith("cycle:") ? view.slice(6) : view === "category" ? board?.cycleId : group?.cycleId;
    if (cycleId) setExpanded(previous => ({ ...previous, [`cycle:${cycleId}`]: true, ...(group || board?.groupId ? { [`season:${group?.id || board.groupId}`]: true } : {}) }));
  }, [view, selectedBoardId, variant, categories, structure.groups]);
  const toggle = (id: string) => setExpanded(previous => ({ ...previous, [id]: !previous[id] }));
  const choose = (board: any) => { onBoard(board); onSelect?.(); if (variant === "header") close(); };
  const leaf = (board: any) => <button key={board.id} type="button" className={`tree-row tree-board ${view === "category" && selectedBoardId === board.id ? "active" : ""}`} onClick={() => choose(board)}>{board.displayName || board.name}</button>;
  const entries = navigation(structure).filter(entry => (variant !== "sidebar" || entry.id !== "backup") && (!entry.id.startsWith("board:") || categories.some(board => `board:${board.id}` === entry.id)));
  return <nav ref={root} onBlur={event=>{if(variant==="header"&&!event.currentTarget.contains(event.relatedTarget as Node|null))close();}} className={`competition-navigation ${variant}-navigation`} aria-label={variant === "sidebar" ? "Explore competitions" : "Main navigation"}>{entries.map(entry => {
    if (entry.id.startsWith("board:")) {
      const board = categories.find(board => `board:${board.id}` === entry.id);
      return board ? <div key={entry.id} className="tree-root">{leaf(board)}</div> : null;
    }
    if (!entry.id.startsWith("cycle:")) return <button key={entry.id} type="button" className={`tree-row ${view === entry.id ? "active" : ""}`} onClick={() => { onNavigate(entry.id); onSelect?.(); if (variant === "header") close(); }}>{entry.label}</button>;
    const cycleId = entry.id.slice(6);
    const boards = categories.filter(board => board.cycleId === cycleId);
    const sections = [...boards.filter(board => !board.groupId).map(board => ({ id: board.id, name: board.displayName || board.name, order: board.sortOrder, board })), ...structure.groups.filter(group => group.cycleId === cycleId).map(group => ({ id: `season:${group.id}`, name: group.name, order: group.order, board: null }))].sort((a,b) => a.order-b.order);
    const active = view === entry.id || view === "category" && boards.some(board => board.id === selectedBoardId) || sections.some(section => section.id === view);
    return <div className="tree-root tree-cycle" key={entry.id} onPointerEnter={event=>{if(event.pointerType==="mouse")hoverCycle(entry.id);}} onPointerLeave={event=>{if(event.pointerType==="mouse")leaveCycle();}}>
      <button type="button" className={`tree-row tree-toggle ${active ? "active" : ""}`} aria-expanded={!!expanded[entry.id]} aria-controls={`${variant}-${cycleId}`} onClick={() => { if(variant==="header"){cancelClose();setExpanded({[entry.id]:true});}else toggle(entry.id); onNavigate(entry.id); }}><span>{entry.label}</span><span aria-hidden="true">{expanded[entry.id] ? "▾" : "▸"}</span></button>
      {expanded[entry.id] && <div className="tree-children cycle-dropdown" id={`${variant}-${cycleId}`}><button type="button" className={`tree-row ${view === entry.id ? "active" : ""}`} onClick={() => {onNavigate(entry.id);onSelect?.();if(variant==="header")close();}}>Hall of Fame</button>{sections.map(section => {
        if (section.board) return leaf(section.board);
        const children = boards.filter(board => `season:${board.groupId}` === section.id).sort((a,b)=>a.sortOrder-b.sortOrder);
        return <div className="tree-season" key={section.id} onPointerEnter={event=>{if(variant==="header"&&event.pointerType==="mouse"){cancelClose();setExpanded({[entry.id]:true,[section.id]:true});}}}><button type="button" className={`tree-row tree-toggle ${view === section.id ? "active" : ""}`} aria-expanded={!!expanded[section.id]} aria-controls={`${variant}-${section.id}`} onClick={() => { if(variant==="header")setExpanded({[entry.id]:true,[section.id]:true});else toggle(section.id); onNavigate(section.id); }}><span>{section.name}</span><span aria-hidden="true">{expanded[section.id] ? "▾" : "▸"}</span></button>{expanded[section.id] && <div className="tree-children division-dropdown" id={`${variant}-${section.id}`}>{children.map(leaf)}{!children.length && <p className="muted">No divisions yet.</p>}</div>}</div>;
      })}</div>}
    </div>;
  })}</nav>;
}
