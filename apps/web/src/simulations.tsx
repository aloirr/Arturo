import { FolderOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  readSimulations,
  saveSimulations,
  simulationLimitsNotice,
  simulationMaxBytes,
  simulationSizeWarning,
} from "@arturo/contracts";
import { Dialog } from "@arturo/ui";
import { example, projects as initialProjects } from "./scenario";

type Copy = ReturnType<typeof readSimulations>;
type Props = Copy & { draft: boolean; restore: (copy: Copy) => void };
type Stage = "ready" | "reading" | "saved" | { error: string } | { preview: Copy };

function prepareCopy({ projects, jobs }: Copy) {
  try {
    return saveSimulations(projects, jobs);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Não foi possível criar a cópia." };
  }
}

export function simulationWarning(next: Copy) {
  const copy = prepareCopy(next);
  return typeof copy === "string"
    ? ""
    : `${copy.error} Salve as simulações no Histórico e continue em outra aba.`;
}

export function SimulationFiles(props: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  return (
    <>
      <button
        type="button"
        className="choice"
        ref={trigger}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <FolderOpen />
        Salvar ou reabrir
      </button>
      {open && (
        <Dialog title="Arquivo de simulações" close={close}>
          <FileActions {...props} close={close} />
        </Dialog>
      )}
    </>
  );
}

function FileActions({ jobs, projects, draft, restore, close }: Props & { close: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const request = useRef(0);
  const [stage, setStage] = useState<Stage>("ready");
  // Continuar ou pausar a tarefa de exemplo também substitui o objeto inicial.
  const blocked =
    draft ||
    jobs.some((job) => job !== example) ||
    projects.some((name) => !initialProjects.includes(name));
  const preview = !blocked && typeof stage === "object" && "preview" in stage && stage.preview;
  useEffect(() => {
    if (preview) cancel.current?.focus();
  }, [preview]);

  function download() {
    const text = prepareCopy({ projects, jobs });
    if (typeof text !== "string") {
      setStage(text);
      return;
    }
    try {
      const link = document.createElement("a");
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      link.href = url;
      link.download = "arturo-simulacoes.json";
      link.click();
      setStage("saved");
    } catch {
      setStage({ error: "Não foi possível baixar a cópia. Verifique as permissões do navegador." });
    }
  }

  async function read(file?: File) {
    if (!file || blocked) return;
    const id = ++request.current;
    if (file.size > simulationMaxBytes) {
      setStage({ error: simulationSizeWarning });
      return;
    }
    setStage("reading");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      if (id === request.current)
        setStage({ error: "Não foi possível ler o arquivo. Escolha uma cópia JSON do Arturo." });
      return;
    }
    if (id !== request.current || !picker.current) return;
    try {
      setStage({ preview: readSimulations(text) });
    } catch (error) {
      setStage({ error: error instanceof Error ? error.message : "Cópia inválida." });
    }
  }

  if (preview)
    return (
      <div className="simulationFiles">
        <p id="simulationPreview">
          <strong>
            {preview.projects.length} {preview.projects.length === 1 ? "projeto" : "projetos"} e{" "}
            {preview.jobs.length} {preview.jobs.length === 1 ? "tarefa" : "tarefas"}
          </strong>
          . A cópia vai substituir o exemplo desta aba. As tarefas incompletas ficarão em pausa.
        </p>
        <button
          ref={cancel}
          type="button"
          className="choice"
          aria-describedby="simulationPreview"
          onClick={close}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="primary"
          aria-describedby="simulationPreview"
          onClick={() => {
            restore(preview);
            close();
          }}
        >
          Confirmar reabertura
        </button>
      </div>
    );

  return (
    <div className="simulationFiles">
      <p>
        O JSON guarda em texto legível os projetos, pedidos, equipes, modos e progresso. A tarefa de
        exemplo, os anexos e os rascunhos ficam de fora.
      </p>
      <p>A cópia inclui todas as simulações, mesmo as ocultas pelos filtros.</p>
      <p>{simulationLimitsNotice} Guarde o arquivo em local seguro.</p>
      <button type="button" className="choice" disabled={stage === "reading"} onClick={download}>
        Salvar simulações
      </button>
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="Arquivo JSON"
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void read(file);
        }}
      />
      <button
        type="button"
        className="choice"
        disabled={blocked}
        onClick={() => picker.current?.click()}
      >
        Reabrir arquivo
      </button>
      {blocked && (
        <p>
          Para manter o trabalho desta aba, abra o Arturo em outra aba vazia e reabra a cópia lá.
        </p>
      )}
      {stage === "reading" && <p role="status">Lendo a cópia…</p>}
      {stage === "saved" && <p role="status">Cópia gerada. Confira os downloads do navegador.</p>}
      {typeof stage === "object" && "error" in stage && <p role="alert">{stage.error}</p>}
    </div>
  );
}
