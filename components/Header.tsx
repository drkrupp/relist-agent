"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { TOWNS } from "@/lib/geo";
import { CATEGORIES } from "@/lib/types";
import { currentUser, useOrders, useThreads, useTown } from "./store";

function Account() {
  const [user, setUser] = useState<string | null>(null);
  useEffect(() => setUser(currentUser()), []);
  if (!user) return null;
  return (
    <span className="small">
      Hi, {user} ·{" "}
      <button
        type="button"
        className="linklike"
        onClick={async () => {
          await fetch("/api/logout", { method: "POST" });
          window.location.assign("/login");
        }}
      >
        Sign out
      </button>
    </span>
  );
}

function SearchBar() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [cat, setCat] = useState(params.get("category") ?? "");
  useEffect(() => {
    setQ(params.get("q") ?? "");
    setCat(params.get("category") ?? "");
  }, [params]);
  return (
    <form
      className="searchbar"
      onSubmit={(e) => {
        e.preventDefault();
        const sp = new URLSearchParams();
        if (q.trim()) sp.set("q", q.trim());
        if (cat) sp.set("category", cat);
        router.push(`/search?${sp.toString()}`);
      }}
    >
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for anything" aria-label="Search" />
      <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
        <option value="">All categories</option>
        {CATEGORIES.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      <button type="submit">Search</button>
    </form>
  );
}

export function Header() {
  const [town, setTown] = useTown();
  const [threads] = useThreads();
  const [orders] = useOrders();
  const open = Object.values(threads).filter((t) => t.messages.length).length;
  return (
    <>
      <div className="topbar">
        <div className="container">
          <div>
            Buying near{" "}
            <select value={town} onChange={(e) => setTown(e.target.value)} aria-label="Your location">
              {TOWNS.map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <Link href="/messages">Messages{open ? ` (${open})` : ""}</Link>
            <Link href="/messages?tab=orders">Purchases{orders.length ? ` (${orders.length})` : ""}</Link>
            <Link href="/lab">Seller lab</Link>
            <Account />
          </div>
        </div>
      </div>
      <header className="header">
        <div className="container">
          <Link href="/" className="logo" aria-label="Relist home">
            relist
            <span className="dot" aria-hidden="true" />
          </Link>
          <Suspense fallback={<div className="searchbar" />}>
            <SearchBar />
          </Suspense>
          <nav className="navlinks">
            <Link href="/agent" className="agent">
              Scout agent
            </Link>
          </nav>
        </div>
      </header>
      <div className="catbar">
        <div className="container">
          {CATEGORIES.map((c) => (
            <Link key={c.id} href={`/search?category=${c.id}`}>
              {c.label}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
