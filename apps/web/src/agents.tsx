import DeepSeek from "@lobehub/icons-static-svg/icons/deepseek-color.svg";
import Grok from "@lobehub/icons-static-svg/icons/grok.svg";
import Manus from "@lobehub/icons-static-svg/icons/manus.svg";
import Perplexity from "@lobehub/icons-static-svg/icons/perplexity-color.svg";
import Mistral from "@lobehub/icons-static-svg/icons/mistral-color.svg";
import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import claude from "@lobehub/icons-static-svg/icons/claude-color.svg";
import openai from "@lobehub/icons-static-svg/icons/openai.svg";
import gemini from "@lobehub/icons-static-svg/icons/gemini-color.svg";
import { providers, type Agent } from "@arturo/contracts";
export const profiles = {
  Claude: {
    icon: claude,
    amount: 78,
    color: "#f3794d",
    role: "Planejamento",
    vendor: "Anthropic",
    paths: [70, 83, 90, 17, 58, 2],
  },
  ChatGPT: {
    icon: openai,
    amount: 64,
    color: "#12b890",
    role: "Desenvolvimento",
    vendor: "OpenAI · Codex",
    paths: [78, 80, 86, 42, 25, 55],
  },
  Gemini: {
    icon: gemini,
    amount: 92,
    color: "#526eff",
    role: "Revisão e testes",
    vendor: "Google",
    paths: [88, 90, 72, 40, 67, 5],
  },
};
export function Logo() {
  return (
    <div className="brand flex items-center gap-2">
      <svg width="40" height="40" viewBox="0 0 44 44" fill="none" aria-hidden="true">
        <path d="M3 36L18.7 5.8a4 4 0 017.1 0L41 36H30L22 18 13 36Z" fill="#275CF6" />
        <path
          d="M18 35Q21 22 39 17Q27 24 24 35Z"
          stroke="var(--panel)"
          strokeWidth="3"
          fill="#568cff"
          paintOrder="stroke"
        />
      </svg>
      Arturo
    </div>
  );
}
export function Mark({ name }: { name: Agent }) {
  if (name !== "Claude" && name !== "Gemini" && name !== "ChatGPT")
    return (
      <span className="mark monogram" aria-hidden="true">
        <img alt="" src={{ DeepSeek, Grok, Manus, Mistral, Perplexity }[name]} />
      </span>
    );
  return (
    <span className={`mark ${name}`}>
      <img src={profiles[name].icon} alt="" />
    </span>
  );
}
function Wave({ name }: { name: (typeof providers)[number] }) {
  const { paths: p, color } = profiles[name];
  const end = name === "Gemini" ? "#9554fc" : name === "ChatGPT" ? "#06c7aa" : "#ff8959";
  function curve(f: number) {
    const a = 26 * Math.sin(f * 4.1),
      b = 21 * Math.sin(f * 4.1 + 2);
    return `M-3 ${p[0] + f * 15} C66 ${p[1] - a / 2} 92 ${p[2] + b} 138 ${p[3] + 30 + a} S215 ${p[4] - b * 1.7} 250 ${p[4] + a} S323 ${p[5] + b * 2} 370 ${p[5] + f * 54 + 10}`;
  }
  return (
    <svg className="wave" aria-hidden="true" viewBox="0 0 360 110" preserveAspectRatio="none">
      <defs>
        <linearGradient id={name}>
          <stop stopColor={color} stopOpacity=".03" />
          <stop offset=".46" stopColor={color} stopOpacity=".83" />
          <stop offset="1" stopColor={end} />
        </linearGradient>
        <linearGradient id={`${name}fill`} x2="0" y2="1">
          <stop stopColor={end} stopOpacity=".33" />
          <stop offset="1" stopColor={color} stopOpacity=".025" />
        </linearGradient>
      </defs>
      {[0, 0.4, 0.8].map((i) => (
        <path key={i} d={`${curve(i)} V116H-3Z`} fill={`url(#${name}fill)`} />
      ))}
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={curve(i / 33)}
          d={curve(i / 33)}
          fill="none"
          stroke={`url(#${name})`}
          opacity={i === 0 ? 0.85 : 0.42}
          strokeWidth={i === 0 ? 1.4 : 0.72}
        />
      ))}
    </svg>
  );
}
export function Cards({ open }: { open: (a: Agent) => void }) {
  return (
    <section className="cards" aria-label="Cotas simuladas">
      {providers.map((name) => (
        <button
          type="button"
          className="card quota"
          key={name}
          style={{ "--tone": profiles[name].color } as CSSProperties}
          onClick={() => open(name)}
        >
          <Wave name={name} />
          <div className="flex items-center gap-3">
            <Mark name={name} />
            <div>
              <h3>{name}</h3>
              <span className="online">
                <i />
                Disponível
              </span>
            </div>
            <ChevronRight className="ml-auto" />
          </div>
          <strong>
            {profiles[name].amount}
            <span>%</span>
          </strong>
          <small>Cota restante</small>
        </button>
      ))}
    </section>
  );
}
