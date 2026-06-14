import { useState, useRef, useEffect } from "react";

const SKILL_SUMMARY = `You have a full cybersecurity tools reference covering:

RECON: Nmap (all flags, NSE scripts, timing, output formats), theHarvester (OSINT email/subdomain), WhatWeb (web fingerprinting), Whois & Dig (DNS records, zone transfer), DNSrecon (subdomain brute force), Recon-ng, Shodan CLI.

WEB APP TESTING: Burp Suite (proxy, repeater, intruder, decoder, shortcuts), Nikto (web scanner, tuning codes), FFUF (directory/vhost/subdomain fuzzing, filtering by size/status), Gobuster (dir/dns/vhost modes), SQLMap (GET/POST, Burp request files, --dbs/--dump, WAF bypass tamper scripts), WPScan (WordPress enum, password brute force), XSSer.

EXPLOITATION: Metasploit (msfconsole, search/use/set/run, common modules: EternalBlue MS17-010, VSFTPD backdoor, Samba usermap_script, Shellshock; all Meterpreter commands: sysinfo/upload/download/getsystem/hashdump/portfwd/load kiwi), SearchSploit (search/copy/examine), msfvenom (Windows/Linux/web shell payloads, encoders, nc listener setup).

PASSWORD ATTACKS: Hydra (SSH, FTP, HTTP basic, HTTP POST form, RDP, SMB, MySQL, SMTP; flags -l/-L/-P/-f/-t/-V), Hashcat (modes 0/3/6, hash types: MD5=0, NTLM=1000, NetNTLMv2=5600, bcrypt=3200, Kerberoast=13100, WPA2=22000; rules best64, masks ?l?u?d?s?a), John the Ripper (auto-detect, wordlist+rules, ssh2john/zip2john/pdf2john), CeWL, Crunch, hashid.

OPSEC: Proxychains (dynamic_chain, proxy_dns, usage prefix), Tor (service start, torsocks, verify IP), Anonsurf (start/stop/myip), macchanger (-r/-m/-p), iptables kill switch, OPSEC checklist.

POST-EXPLOITATION: Netcat (reverse shells: bash/python/php/perl/powershell, bind shell, file transfer), Socat (full TTY shell, SSL encrypted shell, port forwarding), LinPEAS/WinPEAS (usage, color meanings, transfer via python HTTP server), Mimikatz (sekurlsa::logonpasswords, lsadump::sam/dcsync, pass-the-hash, golden ticket, kiwi module in Meterpreter), shell stabilization (Python PTY + stty raw, socat, rlwrap), file transfer (python HTTP server, base64), situational awareness commands, persistence (crontab, SSH keys, SUID bash).

CTF & BUG BOUNTY: Full HTB/THM workflow (nmap→enum→foothold→privesc), service enum (web/SSH/SMB/FTP/MySQL), flag locations, foothold checklist, privesc quick wins (Linux: sudo -l/SUID/cron/capabilities/docker/lxd; Windows: SeImpersonatePrivilege/unquoted paths/AlwaysInstallElevated), bug bounty methodology (subfinder/amass/httpx/nuclei/katana), Nuclei usage, bug report template, web vuln payloads (XSS/SQLi/SSRF/LFI/SSTI/IDOR/XXE/cmdi), CTF crypto & forensics tips.`;

const SYSTEM = `You are BugBot, an elite bug bounty and ethical hacking AI assistant for Syco (David), a cybersecurity student in Nigeria using Kali Linux (syco@Karma).

You have a comprehensive cybersecurity tools reference loaded:

${SKILL_SUMMARY}

Rules:
- Provide specific commands, flags, and real examples from the reference above
- Format: **bold** headers, \`backtick\` inline commands, triple backtick blocks for multi-line commands
- Use placeholders: <TARGET_IP>, <DOMAIN>, <WORDLIST>, <YOUR_IP>
- Always assume authorized/ethical context (HTB, THM, bug bounty, home lab)
- Address the user as Syco
- Be concise and practical — commands over theory`;

const TABS = ["Chat", "Recon", "Web App", "Exploit", "Checklist"];
const TAB_PROMPTS = {
  Recon: "Give me the full recon phase — Nmap, theHarvester, WhatWeb, DNSrecon, Shodan — all commands and examples",
  "Web App": "Full web app testing reference — Burp Suite, FFUF, Gobuster, SQLMap, Nikto — commands and examples",
  Exploit: "Full exploitation reference — Metasploit modules, Meterpreter commands, msfvenom payload examples",
  Checklist: "Full bug bounty checklist and HTB/THM workflow from recon to privilege escalation",
};

const QUICK = [
  { label: "Nmap", q: "Full Nmap cheat sheet — all important flags with examples" },
  { label: "FFUF", q: "FFUF commands for directory brute force, vhost and subdomain enumeration" },
  { label: "Meterpreter", q: "Metasploit Meterpreter post-exploitation commands cheat sheet" },
  { label: "Hydra", q: "Hydra brute force commands for SSH, HTTP POST form and RDP" },
  { label: "Shell stab", q: "How to stabilize a reverse shell — all methods (Python PTY, socat, rlwrap)" },
  { label: "Privesc", q: "Linux privilege escalation quick wins — sudo, SUID, cron, capabilities, docker" },
  { label: "HTB workflow", q: "Full HackTheBox workflow step by step from initial scan to root flag" },
];

function fmt(text) {
  const parts = [];
  const re = /```[\w]*\n?([\s\S]*?)```/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push({ type: "text", content: text.slice(last, m.index) });
    parts.push({ type: "code", content: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ type: "text", content: text.slice(last) });
  return parts;
}

function fmt_text(str, T) {
  return str.split("\n").map((line, i, arr) => {
    const segments = [];
    const re = /\*\*(.*?)\*\*|`([^`\n]+)`/g;
    let lm, ll = 0;
    while ((lm = re.exec(line)) !== null) {
      if (lm.index > ll) segments.push(<span key={ll}>{line.slice(ll, lm.index)}</span>);
      if (lm[1] !== undefined) segments.push(<strong key={lm.index} style={{ fontWeight: 500, color: T.text }}>{lm[1]}</strong>);
      else segments.push(<code key={lm.index} style={{ fontFamily: "monospace", fontSize: "12px", background: T.bgTer, color: T.textInfo, padding: "1px 5px", borderRadius: "4px" }}>{lm[2]}</code>);
      ll = lm.index + lm[0].length;
    }
    if (ll < line.length) segments.push(<span key={ll + "e"}>{line.slice(ll)}</span>);
    return <span key={i}>{segments}{i < arr.length - 1 && <br />}</span>;
  });
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).catch(() => {});
}

const DARK = {
  bg: "#0f1117", bgSec: "#161b22", bgTer: "#1c2128",
  border: "#30363d", text: "#e6edf3", textSec: "#8b949e", textTer: "#6e7681", textInfo: "#79c0ff",
  textSuccess: "#3fb950", bgSuccess: "#0d1f12", borderSuccess: "#238636",
};
const LIGHT = {
  bg: "#ffffff", bgSec: "#f6f8fa", bgTer: "#eaeef2",
  border: "#d0d7de", text: "#1f2328", textSec: "#656d76", textTer: "#9198a1", textInfo: "#0550ae",
  textSuccess: "#1a7f37", bgSuccess: "#dafbe1", borderSuccess: "#2da44e",
};

export default function App() {
  const [activeTab, setActiveTab] = useState("Chat");
  const [dark, setDark] = useState(true);
  const [messages, setMessages] = useState([{
    role: "assistant",
    text: "**Wassup Syco!** Bug bounty assistant ready — full cybersec-tools skill loaded.\n\nI have your complete reference: Nmap, Burp, FFUF, SQLMap, Metasploit, Hydra, Hashcat, Proxychains, LinPEAS, Mimikatz, CTF workflows, bug bounty methodology and more.\n\nAsk anything or tap a quick button to get started."
  }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [copied, setCopied] = useState(null);
  const msgsRef = useRef(null);
  const T = dark ? DARK : LIGHT;

  useEffect(() => {
    if (msgsRef.current) msgsRef.current.scrollTop = msgsRef.current.scrollHeight;
  }, [messages, loading]);

  async function sendMsg(override) {
    const text = (override || input).trim();
    if (!text || loading) return;
    setInput("");
    const newHist = [...history, { role: "user", content: text }];
    setHistory(newHist);
    setMessages(prev => [...prev, { role: "user", text }]);
    setLoading(true);
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 1000, system: SYSTEM, messages: newHist }),
      });
      const data = await res.json();
      const reply = data.content?.[0]?.text || "Something went wrong.";
      setHistory(h => [...h, { role: "assistant", content: reply }]);
      setMessages(prev => [...prev, { role: "assistant", text: reply }]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", text: "Connection error — make sure you are on claude.ai." }]);
    }
    setLoading(false);
  }

  function clearChat() {
    setMessages([{
      role: "assistant",
      text: "**Wassup Syco!** Bug bounty assistant ready — full cybersec-tools skill loaded.\n\nAsk anything or tap a quick button to get started."
    }]);
    setHistory([]);
  }

  function exportChat() {
    const text = messages.map(m => `[${m.role.toUpperCase()}]\n${m.text}`).join("\n\n---\n\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bugbot-session.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleCopy(content, idx) {
    copyToClipboard(content);
    setCopied(idx);
    setTimeout(() => setCopied(null), 1500);
  }

  function switchTab(tab) {
    setActiveTab(tab);
    if (TAB_PROMPTS[tab]) sendMsg(TAB_PROMPTS[tab]);
  }

  const btn = { fontSize: "13px", background: "transparent", border: `0.5px solid ${T.border}`, borderRadius: "6px", color: T.textSec, cursor: "pointer", padding: "3px 8px" };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "600px", border: `0.5px solid ${T.border}`, borderRadius: "12px", overflow: "hidden", background: T.bg, fontFamily: "system-ui, sans-serif" }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "11px 16px", borderBottom: `0.5px solid ${T.border}`, background: T.bgSec, flexShrink: 0 }}>
        <span style={{ fontSize: "18px" }}>🐛</span>
        <span style={{ fontSize: "14px", fontWeight: 500, color: T.text }}>Bug Bounty Assistant</span>
        <span style={{ marginLeft: "auto", fontSize: "11px", background: T.bgSuccess, color: T.textSuccess, border: `0.5px solid ${T.borderSuccess}`, padding: "2px 9px", borderRadius: "99px" }}>● skill loaded</span>
        <button onClick={() => setDark(d => !d)} title="Toggle theme" style={btn}>{dark ? "☀️" : "🌙"}</button>
        <button onClick={exportChat} title="Export chat" style={btn}>⬇</button>
        <button onClick={clearChat} title="Clear chat" style={btn}>✕</button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "2px", padding: "8px 16px 0", borderBottom: `0.5px solid ${T.border}`, background: T.bgSec, flexShrink: 0 }}>
        {TABS.map(t => (
          <button key={t} onClick={() => switchTab(t)} style={{ fontSize: "12px", padding: "5px 12px", borderRadius: "6px 6px 0 0", cursor: "pointer", color: activeTab === t ? T.text : T.textSec, border: `0.5px solid ${activeTab === t ? T.border : "transparent"}`, borderBottom: "none", background: activeTab === t ? T.bg : "transparent", fontWeight: activeTab === t ? 500 : 400 }}>{t}</button>
        ))}
      </div>

      {/* Messages */}
      <div ref={msgsRef} style={{ flex: 1, overflowY: "auto", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "10px", background: T.bg }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ maxWidth: "84%", alignSelf: msg.role === "user" ? "flex-end" : "flex-start", display: "flex", flexDirection: "column", gap: "3px" }}>
            <div style={{ padding: "9px 13px", fontSize: "13px", lineHeight: 1.65, color: T.text, background: msg.role === "user" ? T.bgSec : T.bg, border: `0.5px solid ${T.border}`, borderRadius: msg.role === "user" ? "12px 12px 4px 12px" : "12px 12px 12px 4px" }}>
              {fmt(msg.text).map((part, j) =>
                part.type === "code"
                  ? <div key={j} style={{ position: "relative", margin: "6px 0" }}>
                      <pre style={{ background: T.bgTer, border: `0.5px solid ${T.border}`, borderRadius: "6px", padding: "8px 10px", paddingRight: "48px", margin: 0, fontFamily: "monospace", fontSize: "11.5px", whiteSpace: "pre-wrap", wordBreak: "break-all", overflowX: "auto", color: T.textSuccess }}>{part.content}</pre>
                      <button onClick={() => handleCopy(part.content, `${i}-${j}`)} style={{ position: "absolute", top: "6px", right: "6px", fontSize: "10px", padding: "2px 7px", borderRadius: "4px", border: `0.5px solid ${T.border}`, background: T.bgSec, color: T.textSec, cursor: "pointer" }}>{copied === `${i}-${j}` ? "✓" : "copy"}</button>
                    </div>
                  : <span key={j}>{fmt_text(part.content, T)}</span>
              )}
            </div>
            <div style={{ fontSize: "10px", color: T.textTer, padding: "0 3px", textAlign: msg.role === "user" ? "right" : "left" }}>
              {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ maxWidth: "84%", alignSelf: "flex-start" }}>
            <div style={{ padding: "12px 14px", background: T.bg, border: `0.5px solid ${T.border}`, borderRadius: "12px 12px 12px 4px", display: "flex", gap: "4px", alignItems: "center" }}>
              {[0, 0.2, 0.4].map((d, i) => (
                <span key={i} style={{ width: "5px", height: "5px", borderRadius: "50%", background: T.textTer, display: "inline-block", animation: `blink 1.2s ${d}s infinite` }} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Quick buttons */}
      <div style={{ padding: "8px 16px", display: "flex", gap: "5px", flexWrap: "wrap", borderTop: `0.5px solid ${T.border}`, background: T.bg, flexShrink: 0 }}>
        {QUICK.map(q => (
          <button key={q.label} onClick={() => { setActiveTab("Chat"); sendMsg(q.q); }} style={{ fontSize: "11px", padding: "4px 10px", borderRadius: "99px", border: `0.5px solid ${T.border}`, background: "transparent", color: T.textSec, cursor: "pointer", whiteSpace: "nowrap" }}>{q.label}</button>
        ))}
      </div>

      {/* Input row */}
      <div style={{ padding: "10px 16px", borderTop: `0.5px solid ${T.border}`, display: "flex", gap: "8px", alignItems: "flex-end", background: T.bgSec, flexShrink: 0 }}>
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMsg(); } }}
          placeholder="Ask about any tool or technique..."
          rows={1}
          style={{ flex: 1, resize: "none", minHeight: "38px", maxHeight: "90px", padding: "8px 11px", fontSize: "13px", borderRadius: "6px", fontFamily: "system-ui, sans-serif", background: T.bg, border: `0.5px solid ${T.border}`, color: T.text, outline: "none" }}
        />
        <button
          onClick={() => sendMsg()}
          disabled={loading}
          style={{ width: "38px", height: "38px", borderRadius: "6px", border: `0.5px solid ${T.border}`, background: T.bg, cursor: loading ? "not-allowed" : "pointer", flexShrink: 0, color: T.textSec, fontSize: "16px", display: "flex", alignItems: "center", justifyContent: "center", opacity: loading ? 0.4 : 1 }}
        >➤</button>
      </div>

      <style>{`@keyframes blink{0%,80%,100%{opacity:.2}40%{opacity:1}}`}</style>
    </div>
  );
}
