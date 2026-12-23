import type { ReactNode } from "react";
import type {
  ComponentControlGroup,
  ComponentPreview,
  ComponentPreviewProps,
  Control,
} from "@brucesantos/design-space";

import { Button, Card, StatusBadge, type ButtonSize, type ButtonVariant } from "./primitives.js";

type ButtonPreviewData = {
  state: "default" | "filled" | "empty" | "loading" | "error" | "disabled" | "long-content";
  title: string;
  description: string;
  primaryLabel?: string;
  secondaryLabel?: string;
};

/**
 * Uma dimensão de variação por controle. No painel, cada uma vira um campo no
 * cartão do componente, e as escolhas se combinam: "Perigo" + "Grande" é
 * `?component=actions.buttons&c.variant=danger&c.size=lg`. O que é propriedade
 * do componente fica aqui; o que é conteúdo fica nas fixtures.
 */
const buttonProperties: Control[] = [
  {
    id: "variant",
    label: "Variante",
    description: "Peso visual da ação principal.",
    options: [
      { value: "primary", label: "Primária" },
      { value: "secondary", label: "Secundária" },
      { value: "ghost", label: "Fantasma" },
      { value: "danger", label: "Perigo" },
    ],
  },
  {
    id: "size",
    label: "Tamanho",
    default: "md",
    options: [
      { value: "sm", label: "Pequeno" },
      { value: "md", label: "Médio" },
      { value: "lg", label: "Grande" },
    ],
  },
];

/**
 * Um grupo dá título a um bloco de controles no painel. Este não é de
 * propriedade do `Button`: é de **como ver** o componente — o fundo sob ele.
 * Com `matrix: false`, o botão "Ver matriz completa" deixa o grupo onde está:
 * a matriz são as combinações das propriedades, não vezes cada fundo. O campo
 * continua oferecendo "todos os valores" para quem quiser os dois de uma vez.
 *
 * Os valores são `false` e `true`, então o painel o desenha como toggle, sem
 * nada para configurar. O rótulo das opções é o texto ao lado dele.
 */
const buttonView: ComponentControlGroup = {
  id: "view",
  title: "Visualização",
  note: "Como ver o componente; não é propriedade dele.",
  matrix: false,
  controls: [
    {
      id: "tinted",
      label: "Fundo tingido",
      options: [
        { value: "false", label: "Não" },
        { value: "true", label: "Sim" },
      ],
    },
  ],
};

/** Todos os controles do botão numa lista só, como o preview os recebe. */
const buttonControls: Control[] = [...buttonProperties, ...buttonView.controls];

/** O fundo sob o botão: o que o controle "Fundo tingido" troca. */
function Backdrop({ tinted, children }: { tinted: boolean; children: ReactNode }) {
  return (
    <div className={`flex flex-wrap items-start gap-4 rounded-lg p-3 ${tinted ? "bg-ink-100" : ""}`}>
      {children}
    </div>
  );
}

/**
 * Todas as combinações dos controles soltos, com os demais no valor fixado. O
 * motor só diz quais estão soltos (`freeControls`); as opções são as que este
 * arquivo declarou, e a ordem das combinações é a dos controles.
 */
function casesOf(
  controls: Record<string, string>,
  freeControls: string[],
): { values: Record<string, string>; caption: string }[] {
  let cases = [{ values: controls, caption: "" }];
  for (const control of buttonControls.filter((item) => freeControls.includes(item.id))) {
    cases = cases.flatMap((entry) =>
      control.options.map((option) => ({
        values: { ...entry.values, [control.id]: option.value },
        caption: entry.caption ? `${entry.caption} · ${option.label}` : option.label,
      })),
    );
  }
  return cases;
}

/**
 * O preview combina duas coisas que o painel Variações oferece para o mesmo
 * componente: a **fixture** traz o conteúdo (títulos, rótulos, estado dos
 * dados) e os **controles** trazem as propriedades do componente — aqui,
 * variante e tamanho. Os valores chegam em `controls` já com os padrões
 * aplicados, e sempre são uma das opções declaradas.
 *
 * No painel, todo controle tem também "todos os valores", e o botão "Ver matriz
 * completa" põe todos nisso de uma vez. Os controles que estão assim chegam em
 * `freeControls`, e o preview desenha uma combinação por célula: eles variam, e
 * os que o painel fixou ficam no valor de `controls`. Com `freeControls` vazio
 * sobra uma combinação só. Como a grade aparece é decisão deste arquivo; o
 * motor só entrega o estado.
 *
 * `controls` e `freeControls` são planos: o controle de um grupo (`tinted`,
 * do grupo Visualização) chega como os outros, e o preview não sabe de grupo.
 */
function ButtonPreview({ data, controls, freeControls }: ComponentPreviewProps<ButtonPreviewData>) {
  const variant = controls.variant as ButtonVariant;
  const size = controls.size as ButtonSize;
  const content = data ?? {
    state: "default",
    title: "Botões",
    description: "Ações primárias e secundárias.",
    primaryLabel: "Confirmar",
    secondaryLabel: "Voltar",
  };

  return (
    <main className="min-h-full bg-ink-50 p-8 text-ink-900">
      <h1 className="m-0 text-xl font-semibold">{content.title}</h1>
      <p className="mt-2 text-sm text-ink-500">{content.description}</p>
      <Card className="mt-6 flex flex-wrap items-start gap-4">
        {content.state === "loading" ? (
          <Button size={size} unavailableReason="Aguarde o carregamento">Carregando…</Button>
        ) : content.state === "error" ? (
          <Button variant="secondary" size={size}>Tentar novamente</Button>
        ) : content.state === "empty" ? (
          <span className="text-sm text-ink-500">Nenhuma ação disponível.</span>
        ) : freeControls.length > 0 ? (
          <ul className="m-0 flex list-none flex-wrap items-end gap-x-6 gap-y-5 p-0" aria-label="Matriz de combinações">
            {casesOf(controls, freeControls).map((entry) => (
              <li
                key={`${entry.values.variant}/${entry.values.size}/${entry.values.tinted}`}
                className="flex flex-col items-start gap-2"
              >
                <Backdrop tinted={entry.values.tinted === "true"}>
                  <Button
                    variant={entry.values.variant as ButtonVariant}
                    size={entry.values.size as ButtonSize}
                    unavailableReason={content.state === "disabled" ? "Ação indisponível neste estado" : undefined}
                  >
                    {content.primaryLabel ?? "Confirmar"}
                  </Button>
                </Backdrop>
                {entry.caption && <span className="text-xs text-ink-500">{entry.caption}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <Backdrop tinted={controls.tinted === "true"}>
            <Button
              variant={variant}
              size={size}
              unavailableReason={content.state === "disabled" ? "Ação indisponível neste estado" : undefined}
            >
              {content.primaryLabel ?? "Confirmar"}
            </Button>
            {content.secondaryLabel && (
              <Button variant="secondary" size={size}>{content.secondaryLabel}</Button>
            )}
          </Backdrop>
        )}
      </Card>
    </main>
  );
}

function StatusPreview() {
  return (
    <main className="min-h-full bg-ink-50 p-8 text-ink-900">
      <h1 className="m-0 text-xl font-semibold">Status</h1>
      <p className="mt-2 text-sm text-ink-500">Rótulos preservam o significado sem depender só de cor.</p>
      <Card className="mt-6 flex flex-wrap items-center gap-3">
        <StatusBadge status="draft" />
        <StatusBadge status="in-review" />
        <StatusBadge status="approved" />
        <StatusBadge status="rejected" />
      </Card>
    </main>
  );
}

const buttons: ComponentPreview<ButtonPreviewData> = {
    id: "actions.buttons",
    name: "Botões",
    group: "Ações",
    description: "Variações e indisponibilidade",
    // Origem no sistema real, em texto livre. Aqui o "sistema real" é o próprio
    // template; num produto, aponte para o componente do repositório de produção.
    source: "src/components/primitives.tsx → Button",
    // A função real, a mesma que as telas importam. É por ela que o "Destacar
    // componentes" acha cada botão na tela, sem marcação no JSX.
    implementation: Button,
    preview: ButtonPreview,
    // Propriedades soltas, na seção do componente; o grupo, numa seção própria.
    controls: [...buttonProperties, buttonView],
    defaultFixture: "default",
    fixtures: [
      {
        id: "default",
        label: "Padrão",
        description: "Ações no estado inicial.",
        data: {
          state: "default",
          title: "Botões",
          description: "Ações primárias e secundárias.",
          primaryLabel: "Confirmar",
          secondaryLabel: "Voltar",
        },
      },
      {
        id: "filled",
        label: "Preenchido",
        data: () => ({
          state: "filled",
          title: "Ações preenchidas",
          description: "Conteúdo sintético completo e determinístico.",
          primaryLabel: "Salvar alterações",
          secondaryLabel: "Descartar",
        }),
      },
      {
        id: "empty",
        label: "Vazio",
        data: {
          state: "empty",
          title: "Sem ações",
          description: "O componente não recebeu ações para apresentar.",
        },
      },
      {
        id: "loading",
        label: "Carregando",
        data: {
          state: "loading",
          title: "Carregando ações",
          description: "A interação aguarda dados.",
        },
      },
      {
        id: "error",
        label: "Erro",
        data: {
          state: "error",
          title: "Não foi possível carregar",
          description: "A recuperação permanece disponível.",
        },
      },
      {
        id: "disabled",
        label: "Desabilitado",
        data: {
          state: "disabled",
          title: "Ação indisponível",
          description: "O motivo acompanha a ação.",
          primaryLabel: "Confirmar",
        },
      },
      {
        id: "long-content",
        label: "Conteúdo longo",
        data: {
          state: "long-content",
          title: "Ações com rótulos extensos para verificar quebra e largura",
          description:
            "Texto deliberadamente longo para verificar o comportamento do componente sem depender de conteúdo real.",
          primaryLabel: "Confirmar e continuar para a próxima etapa do processo",
          secondaryLabel: "Voltar sem salvar as alterações realizadas",
        },
      },
    ],
};

export const components: ComponentPreview<any>[] = [
  buttons,
  {
    id: "feedback.status",
    name: "Status",
    group: "Feedback",
    description: "Estados comunicados por texto e cor",
    source: "src/components/primitives.tsx → StatusBadge",
    implementation: StatusBadge,
    preview: StatusPreview,
  },
];
