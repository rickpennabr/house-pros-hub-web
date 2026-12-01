import { proAgentOpenAiTools, type OpenAiTool } from '@/lib/agent/tools';
import { placeOpenAiTools } from '@/lib/agent/place-tools';
import { proOpenAiTools } from '@/lib/agent/pro-tools';
import { proActionOpenAiTools } from '@/lib/agent/pro-actions';
import { memoryOpenAiTools } from '@/lib/chat/probot-memory';
import { visionOpenAiTools } from '@/lib/probot/brain/tools/vision';

/**
 * Everything ProBot can do, in one list: each tool with the skill it belongs to, who may use it,
 * and whether it only reads, needs a Confirm tap, or saves a memory. The chat loop takes its tools
 * from here, so a new tool is added in its skill's module and listed once below.
 */

/** Skills, in the order their tools are offered to the model. */
export type ProbotSkill = 'directory' | 'vision' | 'places' | 'crm' | 'crm_actions' | 'memory';

/** everyone: guests too. signed_in: any account. crm_owner: the business owner (not crew). */
export type ToolAudience = 'everyone' | 'signed_in' | 'crm_owner';

/** read: runs right away. confirm: only prepares a card the person confirms. memory: saves or forgets a fact. */
export type ToolEffect = 'read' | 'confirm' | 'memory';

export interface ProbotToolSpec {
  name: string;
  skill: ProbotSkill;
  audience: ToolAudience;
  effect: ToolEffect;
  /** photos: only when the chat has photos to look at. */
  needs?: 'photos';
  definition: OpenAiTool;
}

/** Tools that only prepare a card; the person taps Confirm (or Approve). */
const CONFIRM_TOOLS = new Set(['create_estimate', 'approve_estimate']);

const SKILLS: Array<{ skill: ProbotSkill; audience: ToolAudience; effect?: ToolEffect; needs?: 'photos'; tools: () => OpenAiTool[] }> = [
  /** Find pros, read a pro's page, request a free estimate. Also offered to outside agents (MCP, API). */
  { skill: 'directory', audience: 'everyone', tools: proAgentOpenAiTools },
  /** Look again at the chat's photos with a new question (detail, damage, before and after). */
  { skill: 'vision', audience: 'everyone', needs: 'photos', tools: visionOpenAiTools },
  /** A homeowner's own places: projects, maintenance, documents, estimates to approve. */
  { skill: 'places', audience: 'signed_in', tools: placeOpenAiTools },
  /** A pro's books and schedule (read only). */
  { skill: 'crm', audience: 'crm_owner', tools: proOpenAiTools },
  /** A pro's actions: remind, mark paid, schedule, log hours, add a plant. Always behind Confirm. */
  { skill: 'crm_actions', audience: 'crm_owner', effect: 'confirm', tools: proActionOpenAiTools },
  /** Facts the person asked ProBot to remember, per profile. */
  { skill: 'memory', audience: 'signed_in', effect: 'memory', tools: memoryOpenAiTools as () => OpenAiTool[] },
];

export function allProbotTools(): ProbotToolSpec[] {
  return SKILLS.flatMap((group) =>
    group.tools().map((definition) => ({
      name: definition.function.name,
      skill: group.skill,
      audience: group.audience,
      effect: group.effect ?? (CONFIRM_TOOLS.has(definition.function.name) ? 'confirm' : 'read'),
      ...(group.needs ? { needs: group.needs } : {}),
      definition,
    }))
  );
}

export interface ToolAccess {
  signedIn: boolean;
  /** Owns the CRM (business owner, on either profile). Crew members do not see the books. */
  crmOwner: boolean;
  /** The chat has photos ProBot can look at. */
  hasPhotos?: boolean;
}

export function mayUse(spec: Pick<ProbotToolSpec, 'audience' | 'needs'>, access: ToolAccess): boolean {
  if (spec.needs === 'photos' && !access.hasPhotos) return false;
  if (spec.audience === 'everyone') return true;
  if (spec.audience === 'signed_in') return access.signedIn;
  return access.signedIn && access.crmOwner;
}

/** The tools this person may use, as model definitions, in skill order. */
export function toolsFor(access: ToolAccess): OpenAiTool[] {
  return allProbotTools()
    .filter((spec) => mayUse(spec, access))
    .map((spec) => spec.definition);
}

/** The spec for a tool name the model called, or null when ProBot has no such tool. */
export function toolSpec(name: string): ProbotToolSpec | null {
  return allProbotTools().find((spec) => spec.name === name) ?? null;
}
