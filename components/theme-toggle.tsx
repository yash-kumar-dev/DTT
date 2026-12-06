'use client';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';

export function ThemeToggle(){
  const {theme,setTheme}=useTheme();
  const [mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const dark=mounted&&theme==='dark';
  return <button type="button" className="btn btn-secondary" onClick={()=>setTheme(dark?'light':'dark')} aria-label={`Switch to ${dark?'light':'dark'} mode`} title={`Switch to ${dark?'light':'dark'} mode`} style={{padding:'8px 11px'}}>{dark?<Sun size={16}/>:<Moon size={16}/>}<span className="desktop-only-label">{mounted?(dark?'Light mode':'Dark mode'):'Appearance'}</span></button>;
}
