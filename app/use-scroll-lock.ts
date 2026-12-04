"use client";
import { useEffect } from "react";

// Reference counting keeps a profile and an admin dialog from unlocking each other.
let locks=0;
let savedRoot="",savedBody="";
export function useScrollLock(active:boolean) {
  useEffect(()=>{
    if(!active)return;
    if(locks++===0){
      savedRoot=document.documentElement.style.overflow;
      savedBody=document.body.style.overflow;
      document.documentElement.style.overflow="hidden";
      document.body.style.overflow="hidden";
    }
    return()=>{
      if(--locks===0){document.documentElement.style.overflow=savedRoot;document.body.style.overflow=savedBody;}
    };
  },[active]);
}
