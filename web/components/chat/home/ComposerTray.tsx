"use client";

import Link from "next/link";
import { createElement, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, PencilRuler, Plug, Plus, Shapes, UserRound, Wand2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SPACE_MCP_SURFACE, loadMcpSurface } from "@/components/mcp/surface";
import { mcpRowStatus, type McpServerStatus, type McpStoreState } from "@/lib/mcp-api";
import type { ComposerResourceCatalog } from "@/hooks/useComposerResources";
import type { ResourceSelection } from "@/features/chat/ChatStateAdapter";
import type { WorkspaceResourceOption } from "@/lib/workspaces-api";
import type { CapabilityDef } from "@/features/capabilities/presentation";
import { useCapabilityLabel } from "@/features/ui-layout/tokens";
import {
  TrayFoot,
  TrayList,
  TrayMenu,
  TrayOption,
  TrayReuse,
  TraySearch,
  type TrayPlacement,
} from "./ComposerTrayMenu";
import AnswerModeMenu, { PartnerLinkMenu, type AnswerModeProps, type PartnerLinkProps } from "./AnswerModeMenu";
import { ConnectorHubIcon, SkillDeckIcon, modeIcon } from "./ComposerIcons";
import type { ComposerControls } from "@/lib/page-customization";
import { CREATE_KINDS, CREATION_KIND_ORDER, type CreationKind } from "@/lib/creations";

const STATUS_DOT: Record<McpServerStatus, string> = {
  connected: "bg-emerald-500",
  connecting: "bg-amber-400",
  error: "bg-red-500",
  needs_auth: "bg-amber-400",
  disabled: "bg-[var(--border)]",
};

const STATUS_LABEL: Record<McpServerStatus, string> = {
  connected: "Connected",
  connecting: "Connecting",
  error: "Error",
  needs_auth: "Needs authorization",
  disabled: "Disabled",
};

/** Long lists get a search box; short ones are faster to scan. */
const SEARCH_FROM = 7;

interface Connector {
  option: WorkspaceResourceOption;
  status: McpServerStatus;
  tools: number;
  error: string;
}

/** Each catalog server's live state, read from the account's MCP store. */
function useConnectors(options: WorkspaceResourceOption[]): Connector[] {
  const [state, setState] = useState<McpStoreState | null>(null);
  useEffect(() => {
    let alive = true;
    void loadMcpSurface(SPACE_MCP_SURFACE)
      .then((next) => {
        if (alive) setState(next);
      })
      // Without the store the tray still lists the servers, just without state.
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return useMemo(
    () =>
      options.map((option) => {
        const [origin, ...rest] = option.id.split(":");
        const name = rest.join(":") || option.name;
        const rows = origin === "deployment" ? state?.user?.deployment.status : state?.status;
        const row = rows?.find((entry) => entry.name === name);
        const config = origin === "account" ? state?.servers[name] : undefined;
        const status: McpServerStatus =
          option.available === false
            ? "disabled"
            : config
              ? mcpRowStatus(config, row)
              : (row?.status ?? "connecting");
        return { option, status, tools: row?.tools.length ?? 0, error: row?.error ?? "" };
      }),
    [options, state],
  );
}

export interface TrayResources {
  catalog: ComposerResourceCatalog;
  selection: ResourceSelection;
  onChange: (selection: ResourceSelection) => void;
}

/** The turn's mode; `""` is a plain conversation, which is no mode at all. */
export interface TrayMode {
  capabilities: CapabilityDef[];
  value: string;
  onChange: (value: string) => void;
}

/** Create mode: which artifact kind this conversation is authoring, if any. */
export interface TrayCreate {
  value: string | null;
  onChange: (value: CreationKind | null) => void;
}

/**
 * The row under the composer: how Dito works this turn, what it can reach in
 * this conversation, and who answers. Every chat shows the same row.
 *
 * Each button is an icon with its name, and a tooltip says what is chosen.
 * Skills and connectors are both narrowing, never granting: the first row of
 * each list is "everything this workspace allows", and picking some limits
 * the conversation to those. The far side is about people, not tools: who
 * DeepTutor works with (partners) and who answers at all.
 */
export function ComposerTray({
  controls,
  placement,
  mode,
  resources,
  create,
  partners,
  answer,
  end,
}: {
  /** Lists open toward the page's free space: below on the home screen, above in a conversation. */
  placement: TrayPlacement;
  controls?: ComposerControls;
  mode?: TrayMode;
  resources?: TrayResources;
  create?: TrayCreate;
  partners?: PartnerLinkProps;
  answer?: AnswerModeProps;
  /** A surface's own control for the far end, where who answers sits. */
  end?: ReactNode;
}) {
  return (
    <div className="dt-composer-tray" data-placement={placement}>
      {mode && <ModeMenu {...mode} placement={placement} />}
      {resources && controls?.skills !== false && <SkillsMenu {...resources} placement={placement} />}
      {resources && controls?.mcp !== false && <ConnectorsMenu {...resources} placement={placement} />}
      {create && controls?.create !== false && <CreateMenu {...create} placement={placement} />}
      {partners && controls?.partners !== false && <PartnerLinkMenu {...partners} placement={placement} />}
      {answer && controls?.preferences !== false && <AnswerModeMenu {...answer} placement={placement} />}
      {end}
    </div>
  );
}

function ModeMenu({ capabilities, value, onChange, placement }: TrayMode & { placement: TrayPlacement }) {
  const { t } = useTranslation();
  const capabilityLabel = useCapabilityLabel();
  const modes = capabilities.filter((cap) => cap.value !== "" && !cap.legacy);
  const chosen = modes.find((cap) => cap.value === value);
  const ChosenIcon = chosen && modeIcon(chosen);
  const row = (cap: CapabilityDef, close: () => void) => {
    const selected = cap.value === chosen?.value;
    const Icon = modeIcon(cap);
    return (
      <TrayOption
        key={cap.value}
        selected={selected}
        // The chosen mode again is the way back to plain conversation.
        onSelect={() => {
          onChange(selected ? "" : cap.value);
          close();
        }}
        leading={<Icon size={22} strokeWidth={1.5} />}
        title={capabilityLabel(cap)}
        meta={t(cap.description)}
      />
    );
  };
  return (
    <TrayMenu
      icon={<Shapes size={14} strokeWidth={1.7} className="shrink-0" />}
      label={t("Mode")}
      value={chosen ? capabilityLabel(chosen) : undefined}
      valueIcon={ChosenIcon && createElement(ChosenIcon, { size: 15, strokeWidth: 1.7, className: "shrink-0" })}
      active={Boolean(chosen)}
      placement={placement}
    >
      {(close) => (
        <TrayList label={t("Mode")} bare>{modes.map((cap) => row(cap, close))}</TrayList>
      )}
    </TrayMenu>
  );
}

function SkillsMenu({ catalog, selection, onChange, placement }: TrayResources & { placement: TrayPlacement }) {
  const { t } = useTranslation();
  const count = selection.skills.length;
  return (
    <TrayMenu
      icon={<Wand2 size={14} strokeWidth={1.7} className="shrink-0" />}
      label={t("Skills")}
      value={count ? t("composer.tray.referenced", { count }) : t("composer.tray.allSkills")}
      active={count > 0}
      placement={placement}
    >
      {(close) => (
        <SkillList
          options={catalog.skills}
          selected={selection.skills}
          onChange={(skills) => onChange({ ...selection, skills })}
          onNavigate={close}
        />
      )}
    </TrayMenu>
  );
}

function SkillList({
  options,
  selected,
  onChange,
  onNavigate,
}: {
  options: WorkspaceResourceOption[];
  selected: string[];
  onChange: (skills: string[]) => void;
  onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const rows = options.filter((option) =>
    `${option.name} ${option.description ?? ""}`.toLocaleLowerCase().includes(needle),
  );
  return (
    <>
      {options.length >= SEARCH_FROM && (
        <TraySearch value={query} onChange={setQuery} placeholder={t("composer.tray.searchSkills")} />
      )}
      <TrayList label={t("Skills")} multi>
        {!needle && (
          <TrayOption
            selected={!selected.length}
            onSelect={() => onChange([])}
            leading={<SkillDeckIcon size={16} strokeWidth={1.6} />}
            title={t("composer.tray.allSkills")}
            meta={t("composer.tray.allSkillsHint")}
          />
        )}
        {rows.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <TrayOption
              key={option.id}
              selected={checked}
              onSelect={() =>
                onChange(checked ? selected.filter((id) => id !== option.id) : [...selected, option.id])
              }
              leading={<Wand2 size={14} strokeWidth={1.7} />}
              title={option.name}
              meta={option.description}
            />
          );
        })}
        {!rows.length && (
          <p className="dt-tray-empty">{t(options.length ? "navigation.noResults" : "composer.tray.noSkills")}</p>
        )}
      </TrayList>
      <TrayFoot>
        <TrayReuse kinds={["skills"]} />
        <Link href="/space/skills" prefetch={false} onClick={onNavigate}>
          {t("composer.tray.manageSkills")}
          <ArrowUpRight size={13} strokeWidth={1.9} />
        </Link>
      </TrayFoot>
    </>
  );
}

function ConnectorsMenu({ catalog, selection, onChange, placement }: TrayResources & { placement: TrayPlacement }) {
  const { t } = useTranslation();
  const connectors = useConnectors(catalog.mcp);
  const count = selection.mcp.length;
  return (
    <TrayMenu
      icon={<Plug size={14} strokeWidth={1.7} className="shrink-0" />}
      label={t("composer.tray.connectors")}
      value={count ? t("composer.tray.referenced", { count }) : t("composer.tray.allConnectors")}
      active={count > 0}
      placement={placement}
    >
      {(close) => (
        <>
          <TrayList label={t("composer.tray.connectors")} multi>
            {connectors.length > 0 && (
              <TrayOption
                selected={!count}
                onSelect={() => onChange({ ...selection, mcp: [] })}
                leading={<ConnectorHubIcon size={16} strokeWidth={1.6} />}
                title={t("composer.tray.allConnectors")}
                meta={t("composer.tray.allConnectorsHint")}
              />
            )}
            {connectors.map((item) => {
              const checked = selection.mcp.includes(item.option.id);
              return (
                <TrayOption
                  key={item.option.id}
                  selected={checked}
                  disabled={item.status === "disabled"}
                  onSelect={() =>
                    onChange({
                      ...selection,
                      mcp: checked
                        ? selection.mcp.filter((id) => id !== item.option.id)
                        : [...selection.mcp, item.option.id],
                    })
                  }
                  leading={
                    <>
                      <Plug size={14} strokeWidth={1.7} />
                      <span className={`dt-tray-lead-status ${STATUS_DOT[item.status]}`} />
                    </>
                  }
                  title={item.option.name}
                  meta={
                    item.status === "connected"
                      ? t("composer.tray.tools", { count: item.tools })
                      : item.status === "error" && item.error
                        ? item.error
                        : t(STATUS_LABEL[item.status])
                  }
                />
              );
            })}
            {!connectors.length && <p className="dt-tray-empty">{t("composer.tray.noConnectors")}</p>}
          </TrayList>
          <TrayFoot>
            <TrayReuse kinds={["mcp"]} />
            <Link href="/space/mcp" prefetch={false} onClick={close}>
              <Plus size={13} strokeWidth={1.9} />
              {t("composer.tray.addConnector")}
            </Link>
          </TrayFoot>
        </>
      )}
    </TrayMenu>
  );
}

/**
 * Create mode: picking Skill or Persona drops a lead chip ("create skill" /
 * "create persona") that turns every following turn into authoring that
 * artifact — see `ComposerLead` and `ChatComposer`'s `createToken`. Picking
 * the kind already chosen clears it, the same toggle `ModeMenu` uses.
 */
function CreateMenu({ value, onChange, placement }: TrayCreate & { placement: TrayPlacement }) {
  const { t } = useTranslation();
  const chosen = value && value in CREATE_KINDS ? (value as CreationKind) : null;
  const ChosenIcon = chosen && CREATE_KINDS[chosen].icon;
  return (
    <TrayMenu
      icon={<PencilRuler size={14} strokeWidth={1.7} className="shrink-0" />}
      label={t("Create")}
      value={chosen ? t(CREATE_KINDS[chosen].labelKey) : undefined}
      valueIcon={ChosenIcon && <ChosenIcon size={15} strokeWidth={1.7} className="shrink-0" />}
      active={Boolean(chosen)}
      placement={placement}
    >
      {(close) => (
        <TrayList label={t("Create")} bare>
          {CREATION_KIND_ORDER.map((kind) => {
            const def = CREATE_KINDS[kind];
            const Icon = def.icon;
            const selected = kind === chosen;
            return (
              <TrayOption
                key={kind}
                selected={selected}
                onSelect={() => {
                  onChange(selected ? null : kind);
                  close();
                }}
                leading={<Icon size={22} strokeWidth={1.5} />}
                title={t(def.labelKey)}
                meta={t(def.hintKey)}
              />
            );
          })}
        </TrayList>
      )}
    </TrayMenu>
  );
}
