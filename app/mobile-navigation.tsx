"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CompetitionNavigation from "./competition-navigation";
import { useScrollLock } from "./use-scroll-lock";
import type { Competition } from "@/lib/competition";

type Props={structure:Competition;categories:any[];view:string;selectedBoardId?:string;onNavigate:(id:string)=>void;onBoard:(board:any)=>void};
export default function MobileNavigation(props:Props) {
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
  const close=()=>setOpen(false);
  useScrollLock(open);
  useEffect(()=>{
    const media=window.matchMedia("(min-width: 851px)");
    const resize=()=>{if(media.matches)setOpen(false);};
    media.addEventListener("change",resize);return()=>media.removeEventListener("change",resize);
  },[]);
  useEffect(()=>{
    if(!open)return;
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const keyboard=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){event.preventDefault();close();return;}
      if(event.key!=="Tab")return;
      const controls=panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]');
      if(!controls?.length)return;
      const first=controls[0],last=controls[controls.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    document.addEventListener("keydown",keyboard);
    return()=>{document.removeEventListener("keydown",keyboard);trigger.current?.focus();};
  },[open]);
  return <>
    <button ref={trigger} type="button" className="mobile-menu-trigger" aria-label="Open navigation menu" aria-expanded={open} aria-controls="mobile-navigation-panel" onClick={()=>setOpen(value=>!value)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
    {open&&createPortal(<div className="mobile-menu-overlay" onPointerDown={event=>{if(event.target===event.currentTarget)close();}}><div ref={panel} id="mobile-navigation-panel" className="mobile-menu-panel" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title"><div className="mobile-menu-heading"><div><p className="eyebrow">PALLET TOWN CAFE</p><h2 id="mobile-menu-title">Explore</h2></div><button type="button" className="mobile-menu-close" aria-label="Close navigation menu" onClick={close}>×</button></div><p className="mobile-menu-hint">Open a cycle to explore its boards and divisions.</p><CompetitionNavigation {...props} variant="mobile" onSelect={close}/></div></div>,document.body)}
  </>;
}
