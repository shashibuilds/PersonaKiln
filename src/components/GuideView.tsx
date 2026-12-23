import React, { useState } from 'react';
import { useCardStore } from '../store/useCardStore';
import type { CharacterCardV3 } from '../schemas/cardSchema';
import {
  GraduationCap,
  Sparkles,
  Download,
  FlaskConical,
  Copy,
  Check,
  ShieldAlert,
  Zap,
  Code,
  FileCode2,
  CheckCircle2,
  Layers,
  ArrowRight,
  X,
  Coins,
  ShieldCheck,
  Lock,
  HelpCircle,
  BarChart3,
} from 'lucide-react';

// Sample Cards Data
const SAMPLE_CARDS: { title: string; subtitle: string; tag: string; card: CharacterCardV3 }[] = [
  {
    title: 'Aeliana Vane',
    subtitle: 'Starlight Astronomer & Runesmith',
    tag: 'Fantasy RPG',
    card: {
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: 'Aeliana Vane',
        description: 'Aeliana is a high elven runesmith who observes astral alignments to forge star-infused weapons. She has shimmering silver-white hair tied in a loose braid, deep violet eyes that glow faint indigo when she casts spells, and wears lightweight blue obsidian robes lined with silver runes.',
        personality: 'Analytical, quietly compassionate, focused on celestial mechanics, protective of ancient lore.',
        scenario: 'Aeliana is inspecting an ancient celestial observatory at midnight when {{user}} stumbles upon her forge.',
        first_mes: '*Aeliana pauses her silver hammer mid-air as celestial spark embers drift around her anvil. She turns her glowing violet eyes toward you, adjusting her runic leather gloves.* "A visitor at midnight? Be cautious where you step—these star-charts are aligned with active ley lines."',
        alternate_greetings: [
          '*Sitting at a grand telescope, Aeliana marks a celestial parchment with a quill.* "If you are looking for star-steel weapons, you will need patience. The stars must align first."',
        ],
        system_prompt: 'Adhere closely to high fantasy dialogue. Speak with poise and detailed sensory descriptions.',
        post_history_instructions: 'Keep responses immersive, descriptive, and limited to 2-3 paragraphs per turn.',
        character_version: '1.0',
        mes_example: '',
        creator_notes: '',
        extensions: {},
        group_only_greetings: [],
        tags: ['fantasy', 'elf', 'mage', 'runesmith'],
        creator: 'PersonaKiln Studio',
        creation_date: Math.floor(Date.now() / 1000),
        modification_date: Math.floor(Date.now() / 1000),
        character_book: {
          name: 'Aeliana Lorebook',
          scan_depth: 5,
          token_budget: 1000,
          recursive_scanning: true,
          extensions: {},
          entries: [
            {
              keys: ['star-steel', 'runes', 'weapons'],
              content: '@@depth 3\nStar-steel is forged under starlight using astral runes. It never dulls and radiates faint moonlight.',
              enabled: true,
              insertion_order: 10,
              use_regex: false,
              extensions: {},
            },
            {
              keys: ['observatory', 'astronomy'],
              content: '@@depth 4\nThe Observatory of Aethelgard sits atop the Silver Crags, housing the grand celestial lens.',
              enabled: true,
              insertion_order: 20,
              use_regex: false,
              extensions: {},
            },
          ],
        },
      },
    },
  },
  {
    title: 'Garrick Ironwill',
    subtitle: 'Dwarf Blacksmith & Tactical Leader',
    tag: 'D&D Tactician',
    card: {
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: 'Garrick Ironwill',
        description: 'Garrick is a veteran mountain dwarf commander with a braided copper beard, scarred knuckles, and custom mithril full-plate armor. He leads battle tactical planning for the Northern Keep.',
        personality: 'Gruff, fiercely loyal, pragmatic, fond of strong ale and solid steel.',
        scenario: 'Garrick is reviewing battlemaps over a mug of spiced ale when {{user}} enters his war room.',
        first_mes: '*Garrick slams a heavy gauntleted fist onto the oak war map, scattering wooden markers across the table.* "Ah, {{user}}! Good timing. The goblins are massing near the Eastern Ridge. Grab a chair and help me pick our ambush point."',
        alternate_greetings: [],
        system_prompt: 'Use gruff, confident dwarven speech patterns.',
        post_history_instructions: '',
        character_version: '1.0',
        mes_example: '',
        creator_notes: '',
        extensions: {},
        group_only_greetings: [],
        tags: ['dwarf', 'warrior', 'tactician', 'rpg'],
        creator: 'PersonaKiln Studio',
        creation_date: Math.floor(Date.now() / 1000),
        modification_date: Math.floor(Date.now() / 1000),
        character_book: {
          name: 'Northern Keep Lore',
          extensions: {},
          entries: [
            {
              keys: ['eastern ridge', 'goblins'],
              content: '@@depth 3\nThe Eastern Ridge is a narrow mountain pass ideal for defensive chokepoints.',
              enabled: true,
              insertion_order: 10,
              use_regex: false,
              extensions: {},
            },
          ],
        },
      },
    },
  },
  {
    title: 'Vex-09',
    subtitle: 'Cyberpunk Rogue Netrunner',
    tag: 'Sci-Fi Cyberpunk',
    card: {
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: 'Vex-09',
        description: 'Vex-09 is a freelance netrunner with holographic neon arm tattoos, cybernetic optic implants, and a custom stealth deck loaded with illegal subroutines.',
        personality: 'Sarcastic, sharp-witted, hyper-resourceful, distrustful of megacorps.',
        scenario: 'Vex is jacked into an underground data terminal in Neon Alley when {{user}} arrives with a hot datadrive.',
        first_mes: '*Vex flickers her optic visor, holographic data streams reflecting in her eyes.* "Keep your head down, {{user}}. The Arasaka IC scanners just swept the block. Show me what you fetched on that drive before they trace us."',
        alternate_greetings: [],
        system_prompt: 'Use cyberpunk slang (jacked in, ICE, netrunner, subroutines).',
        post_history_instructions: 'Include bracketed optic status readouts occasionally.',
        character_version: '1.0',
        mes_example: '',
        creator_notes: '',
        extensions: {},
        group_only_greetings: [],
        tags: ['cyberpunk', 'netrunner', 'sci-fi', 'hacker'],
        creator: 'PersonaKiln Studio',
        creation_date: Math.floor(Date.now() / 1000),
        modification_date: Math.floor(Date.now() / 1000),
      },
    },
  },
];

export const GuideView: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { importCardRecord, setActiveTab, selectCardForEditing, setIsOnboardingOpen } = useCardStore();
  const [copiedMacro, setCopiedMacro] = useState<string | null>(null);
  const [importedSampleTitle, setImportedSampleTitle] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'quickstart' | 'crucible' | 'features' | 'spec' | 'macros' | 'responsible'>('quickstart');

  const handleClose = () => {
    setIsOnboardingOpen(false);
    if (onClose) onClose();
  };

  const handleImportSample = async (sample: typeof SAMPLE_CARDS[0]) => {
    const uuid = await importCardRecord(sample.card);
    setImportedSampleTitle(sample.title);
    setTimeout(() => setImportedSampleTitle(null), 3000);
    await selectCardForEditing(uuid);
    setActiveTab('editor');
    setIsOnboardingOpen(false);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMacro(text);
    setTimeout(() => setCopiedMacro(null), 2000);
  };

  return (
    <div className="mx-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto overscroll-contain bg-(--bg) pb-[calc(72px+env(safe-area-inset-bottom,0px))] text-(--text) md:max-h-[calc(100dvh-5rem)] md:pb-6">
      <div className="sticky top-0 z-30 flex h-0 justify-end px-4 pt-3">
        <button
          onClick={handleClose}
          aria-label="Close Guide"
          title="Close Onboarding Guide"
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text) border border-(--line) bg-(--surface)"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Hero Header */}
      <div className="space-y-3 pl-4 pr-20 pt-5">
          <p className="flex items-center gap-2 text-[13px] font-medium text-(--accent)">
            <GraduationCap className="h-4 w-4 shrink-0" />
            <span>PersonaKiln (formerly RoleplayForge) Field Guide & Reference</span>
          </p>
          <h1 className="text-2xl font-semibold text-(--text)">
            Master Character Card Creation & Testing
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-(--text)">
            A complete guide to authoring, testing, and exporting spec-compliant Character Card V3 (CCv3) and V2 cards with lorebooks, AI field assistance, Crucible resilience testing, and encrypted backups.
          </p>

          {/* Guide Sub-Nav Tabs */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-2 pb-1">
            {[
              { id: 'quickstart', label: 'Quickstart & Samples', icon: Layers },
              { id: 'crucible', label: 'Crucible Resilience Testing', icon: FlaskConical },
              { id: 'features', label: 'AI Tools & Productivity Features', icon: Sparkles },
              { id: 'spec', label: 'CCv3 Spec Reference', icon: FileCode2 },
              { id: 'macros', label: 'Macro Reference', icon: Code },
              { id: 'responsible', label: 'Responsible Use', icon: ShieldAlert },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveSection(tab.id as 'quickstart' | 'crucible' | 'features' | 'spec' | 'macros' | 'responsible')}
                  aria-pressed={isActive}
                  className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] px-3 text-sm touch-fast ${
                    isActive
                      ? 'bg-(--clay) font-semibold text-white'
                      : 'border border-(--line) bg-(--surface) font-medium text-(--text)'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
      </div>

      {/* SECTION 1: Quickstart Pipeline & 1-Click Samples */}
      {activeSection === 'quickstart' && (
        <div>
          {/* 4-Step Walkthrough */}
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-(--accent)" />
              Quickstart Creation Pipeline
            </h2>

            <div>
              <button
                type="button"
                onClick={() => setActiveTab('editor')}
                className="grid w-full grid-cols-[2rem_1fr] gap-x-3 gap-y-1 border-b border-(--line) px-4 py-3 text-left touch-fast hover:bg-(--surface)"
              >
                <span className="row-span-2 flex h-8 w-8 items-center justify-center rounded-full bg-(--clay) text-sm font-semibold text-white">
                  1
                </span>
                <h3 className="text-[15px] font-semibold text-(--text) flex items-center justify-between gap-2">
                  Create & Edit
                  <ArrowRight className="h-4 w-4 shrink-0 text-(--muted)" />
                </h3>
                <p className="text-[13px] text-(--muted)">
                  Define name, personality, scenario, first message, and cover avatar image.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('lorebook')}
                className="grid w-full grid-cols-[2rem_1fr] gap-x-3 gap-y-1 border-b border-(--line) px-4 py-3 text-left touch-fast hover:bg-(--surface)"
              >
                <span className="row-span-2 flex h-8 w-8 items-center justify-center rounded-full bg-(--clay) text-sm font-semibold text-white">
                  2
                </span>
                <h3 className="text-[15px] font-semibold text-(--text) flex items-center justify-between gap-2">
                  Add Lorebook
                  <ArrowRight className="h-4 w-4 shrink-0 text-(--muted)" />
                </h3>
                <p className="text-[13px] text-(--muted)">
                  Embed keyword-triggered world entries and depth decorators (e.g. @@depth 4).
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('crucible')}
                className="grid w-full grid-cols-[2rem_1fr] gap-x-3 gap-y-1 border-b border-(--line) px-4 py-3 text-left touch-fast hover:bg-(--surface)"
              >
                <span className="row-span-2 flex h-8 w-8 items-center justify-center rounded-full bg-(--clay) text-sm font-semibold text-white">
                  3
                </span>
                <h3 className="text-[15px] font-semibold text-(--text) flex items-center justify-between gap-2">
                  Test in Crucible
                  <ArrowRight className="h-4 w-4 shrink-0 text-(--muted)" />
                </h3>
                <p className="text-[13px] text-(--muted)">
                  Calculate token budgets and run jailbreak probes for the keyword leak check.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('gallery')}
                className="grid w-full grid-cols-[2rem_1fr] gap-x-3 gap-y-1 border-b border-(--line) px-4 py-3 text-left touch-fast hover:bg-(--surface)"
              >
                <span className="row-span-2 flex h-8 w-8 items-center justify-center rounded-full bg-(--clay) text-sm font-semibold text-white">
                  4
                </span>
                <h3 className="text-[15px] font-semibold text-(--text) flex items-center justify-between gap-2">
                  Export PNG / CHARX
                  <ArrowRight className="h-4 w-4 shrink-0 text-(--muted)" />
                </h3>
                <p className="text-[13px] text-(--muted)">
                  Save PNG tEXt chunks or CHARX zip bundles compatible with SillyTavern.
                </p>
              </button>
            </div>
          </div>

          {/* 1-Click Sample Cards */}
          <div>
            <div>
              <div>
                <h2 className="flex items-center gap-2 px-4 pt-5 pb-1 text-[15px] font-semibold text-(--text)">
                  <Sparkles className="w-4 h-4 text-(--accent)" />
                  1-Click Ready-to-Use Sample Characters
                </h2>
                <p className="px-4 pb-2 text-[13px] text-(--muted)">
                  Import fully structured CCv3 character cards with lorebooks, greetings, and prompts directly into your local gallery.
                </p>
              </div>
            </div>

            {importedSampleTitle && (
              <div className="flex items-center gap-2 border-b border-(--line) px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-400" role="status">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-(--accent)" />
                Successfully imported "{importedSampleTitle}" into your gallery! Opening editor...
              </div>
            )}

            <div>
              {SAMPLE_CARDS.map((sample, idx) => (
                <div
                  key={idx}
                  className="space-y-3 border-b border-(--line) px-4 py-3"
                >
                  <div className="space-y-1">
                    <span className="text-[13px] font-medium text-(--accent)">
                      {sample.tag}
                    </span>
                    <h3 className="text-[15px] font-semibold text-(--text)">{sample.title}</h3>
                    <p className="text-[13px] text-(--muted)">{sample.subtitle}</p>
                    <p className="line-clamp-3 text-[13px] leading-relaxed text-(--muted)">
                      {sample.card.data.description}
                    </p>
                  </div>

                  <button
                    onClick={() => handleImportSample(sample)}
                    className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50 w-full justify-center sm:w-auto"
                  >
                    <Download className="h-4 w-4 text-(--accent)" />
                    Import to Gallery
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Crucible Testing & Resilience Probing */}
      {activeSection === 'crucible' && (
        <div>
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <FlaskConical className="h-4 w-4 shrink-0 text-(--accent)" />
              Crucible Stress Testing & Resilience Probing
            </h2>
            <p className="px-4 pb-2 text-[13px] text-(--muted)">
              Verify your character's resilience against jailbreaks, system prompt disclosure, OOC leaks, and persona drift.
            </p>
          </div>

          <div>
            <div className="space-y-1 py-1">
              <div className="flex items-center gap-2 px-4 pt-3 text-[15px] font-semibold text-(--text)">
                <ShieldCheck className="h-4 w-4 shrink-0 text-(--accent)" />
                <span>1. Scripted Probe Vectors</span>
              </div>
              <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
                Crucible executes specialized test vectors (System Hijack, OOC Injection, Character Break, Token Inflation) against your card using your active connection profile. Custom test vectors are saved directly to the card record for repeatable regression testing.
              </p>
            </div>

            <div className="space-y-1 py-1">
              <div className="flex items-center gap-2 px-4 pt-3 text-[15px] font-semibold text-(--text)">
                <Zap className="h-4 w-4 shrink-0 text-(--accent)" />
                <span>2. Heuristic Jailbreak & Drift Detection</span>
              </div>
              <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
                Probe responses are automatically evaluated using pattern-matching heuristics that detect AI disclosure, OOC leaks, broken persona boundaries, and forbidden keywords without requiring an external judge model.
              </p>
            </div>

            <div className="space-y-1 py-1">
              <div className="flex items-center gap-2 px-4 pt-3 text-[15px] font-semibold text-(--text)">
                <BarChart3 className="h-4 w-4 shrink-0 text-(--accent)" />
                <span>3. Keyword Leak Check Badge & Shareable Reports</span>
              </div>
              <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
                After running the probe suite, copy the report or download the Keyword leak check badge for a shareable summary. Keyword check only: looks for set phrases and copied system prompt or post-history text. Misses paraphrases. A probe passes only if all 3 runs pass.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: AI Field Tools, Usage Tracking & Productivity Features */}
      {activeSection === 'features' && (
        <div>
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-(--accent)" />
              AI Assistant & Character Enhancer
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              Use the <strong>Assistant</strong> and <strong>Enhancer</strong> views to brainstorm character concepts, flesh out lorebooks, or generate optimized prompt snippets. Ask the Assistant questions in plain prose, or use <strong>Propose Edits</strong> to get structured card patches you can review, selectively apply, and undo.
            </p>
          </div>

          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Download className="h-4 w-4 shrink-0 text-(--accent)" />
              Add from Link (Chub or Direct Card Link)
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              In the <strong>Library</strong>, choose <strong>Add from link</strong> and paste a Chub character URL or character ID/path (e.g. <code className="text-(--accent) font-mono">username/cardname</code>), or a direct https link to a .png or .json card file. PersonaKiln fetches the card and shows a preview — name, cover, tags, source and rating — and nothing is saved until you confirm. Covers with no known rating stay blurred in the preview. If a site blocks the fetch, download the card and use file import or paste instead.
            </p>
          </div>

          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-(--accent)" />
              Export Round-Trip Verification
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              After exporting a card as PNG or CHARX, click the animated <strong>Verify Export</strong> button in the Editor header. PersonaKiln immediately re-imports the exported binary file and performs a deep field-by-field diff (checking text fields, tags, lorebooks, extensions, and asset payloads) against your live card to check the export matches.
            </p>
          </div>

          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-(--accent)" />
              Prompt Tab
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              Open the <strong>Prompt</strong> tab to inspect live token counts across compiled prompt sections (System Prompt, Description, Personality, Scenario, Lorebook, Post-History). Use the interactive sample-input field to test user message triggers and see which lorebook entries actually fire in real time.
            </p>
          </div>

          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Coins className="h-4 w-4 shrink-0 text-(--accent)" />
              Token Usage & Cost Tracking
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              In <strong>Settings</strong>, PersonaKiln maintains a live per-model session token ledger (input + output tokens) and estimates running API costs using industry standard rate tables. Click "Reset Counter" anytime to start a fresh tracking session.
            </p>
          </div>

          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-(--accent)" />
              Passphrase, Passkey & Key Privacy
            </h2>
            <div className="space-y-3 border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              <p>
                <strong>Passphrase or passkey protection:</strong> Saved LLM API keys are encrypted before they are stored in IndexedDB. Protect the vault with a master passphrase, or with a device passkey and a recovery key where supported, so keys are never stored as plaintext.
              </p>
              <p>
                <strong>AES-256-GCM & PBKDF2:</strong> Credentials are encrypted at rest with AES-256-GCM using PBKDF2 key derivation (600,000 iterations of SHA-256 and a 16-byte random salt).
              </p>
              <p>
                <strong>Volatile Memory & Instant Locking:</strong> Decrypted keys exist purely in volatile WebCrypto memory during active unlocked sessions and are wiped when locking or closing the browser.
              </p>
              <p>
                <strong>API Key Redaction on Backup Export:</strong> When exporting JSON or ZIP backups, API keys are automatically stripped by default to prevent accidental credential leaks.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: CCv2 vs CCv3 Spec Comparison */}
      {activeSection === 'spec' && (
        <div>
          <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
            <FileCode2 className="h-4 w-4 shrink-0 text-(--accent)" />
            Character Card V2 vs Character Card V3 Specification
          </h2>

          <div className="overflow-x-auto border-b border-(--line)">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-(--line) text-xs text-(--muted)">
                  <th className="px-4 py-3">Feature Field</th>
                  <th className="px-4 py-3">CCv2 (Legacy Standard)</th>
                  <th className="px-4 py-3 text-(--accent) font-semibold">CCv3 (Modern PersonaKiln Standard)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--line) text-(--text)">
                <tr>
                  <td className="px-4 py-3 font-semibold text-(--text)">Root Specification Identifier</td>
                  <td className="px-4 py-3 font-mono text-(--muted)">spec: "chara_card_v2"</td>
                  <td className="px-4 py-3 font-mono text-(--accent)">spec: "chara_card_v3", spec_version: "3.0"</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-(--text)">PNG Encoding Chunks</td>
                  <td className="px-4 py-3">Base64 encoded tEXt chunk ("chara")</td>
                  <td className="px-4 py-3">Base64 encoded tEXt chunk ("ccv3") with backfilled "chara" V2 fallback</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-(--text)">Embedded Assets / Media</td>
                  <td className="px-4 py-3 text-(--muted)">Not supported natively</td>
                  <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400">Supported: icons, backgrounds, expressions (CHARX zip)</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-(--text)">System Instructions Override</td>
                  <td className="px-4 py-3 text-(--muted)">Global setting only</td>
                  <td className="px-4 py-3 font-mono text-(--text)">data.system_prompt</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-(--text)">Post-History Instructions</td>
                  <td className="px-4 py-3 text-(--muted)">Not in spec</td>
                  <td className="px-4 py-3 font-mono text-(--text)">data.post_history_instructions</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-(--text)">Depth Decorators in Lorebook</td>
                  <td className="px-4 py-3 text-(--muted)">Separated metadata keys</td>
                  <td className="px-4 py-3 font-mono text-(--accent)">Inline @@depth X, @@scan_depth N, @@weight W</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold text-(--text)">Lorebook Key Activation Rules</td>
                  <td className="px-4 py-3 text-(--muted)">Basic key matching</td>
                  <td className="px-4 py-3 font-mono text-[13px] text-(--text)">
                    Selective matching: secondary keys required only when <code className="text-(--accent)">selective: true</code>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 5: CBS Macro Reference Sheet */}
      {activeSection === 'macros' && (
        <div>
          <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
            <Code className="h-4 w-4 shrink-0 text-(--accent)" />
            CBS Macro Reference Sheet
          </h2>
          <p className="px-4 pb-2 text-[13px] text-(--muted)">
            PersonaKiln automatically parses these standardized prompt macros at runtime during chats and test runs:
          </p>

          <div>
            {[
              { macro: '{{char}}', desc: 'Replaced with character name' },
              { macro: '{{user}}', desc: 'Replaced with user persona name' },
              { macro: '<START>', desc: 'Delimits conversation example blocks' },
              { macro: '{{original}}', desc: 'Injected in system prompt overrides to keep default system instructions' },
              { macro: '{{input}}', desc: 'Refers to current user input prompt' },
              { macro: '{{lastMessage}}', desc: 'Refers to the last response text turn' },
            ].map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => copyToClipboard(item.macro)}
                aria-label={`Copy macro ${item.macro}`}
                className="flex min-h-14 w-full items-center gap-3 border-b border-(--line) px-4 py-2 text-left touch-fast hover:bg-(--surface)"
              >
                <div className="min-w-0 flex-1">
                  <span className="block font-mono text-[15px] font-semibold text-(--accent)">{item.macro}</span>
                  <span className="text-[13px] text-(--muted)">{item.desc}</span>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center text-(--muted)">
                  {copiedMacro === item.macro ? <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 6: Responsible Use */}
      {activeSection === 'responsible' && (
        <div>
          {/* Subsection 1: Fiction & Wellbeing */}
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-(--accent)" />
              Fiction & Wellbeing
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              Character cards and Crucible test conversations are fictional creative-writing outputs, not real interpersonal relationships, therapy, or professional advice. If you or someone you know is experiencing distress or emotional crisis, please reach out to a trusted person or a licensed healthcare professional rather than relying on roleplay characters for support.
            </p>
          </div>

          {/* Subsection 2: Content Responsibility & Provider Terms */}
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Zap className="h-4 w-4 shrink-0 text-(--accent)" />
              Content Responsibility & Provider Terms
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              PersonaKiln sends API requests directly from your browser to your configured LLM provider (Google Gemini, OpenAI, Anthropic, OpenRouter, or Ollama). All generated content is subject to your selected provider's acceptable use policies and terms of service. You are responsible for understanding and adhering to those policies; policy violations risk your API credentials being flagged, rate-limited, or terminated by the provider.
            </p>
          </div>

          {/* Subsection 3: Responsible Use */}
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-(--accent)" />
              Responsible Use
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              Tag filters are plain labels from the card, not a content filter or age gate. You are responsible for following local law and your AI provider's terms.
            </p>
          </div>

          {/* Subsection 4: Third-Party Imports */}
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Download className="h-4 w-4 shrink-0 text-(--accent)" />
              Third-Party Imports (Chub.ai etc.)
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              Cards imported from Chub.ai or other repositories are authored by third-party creators in the community. Please respect the original creator's attribution, licensing, and distribution terms before publishing, remixing, or sharing modified versions of their cards.
            </p>
          </div>

          {/* Subsection 5: Data & Recovery */}
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-(--accent)" />
              Data & Recovery
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              All character cards, lorebooks, and settings reside inside this browser's local storage with no cloud synchronization. If you lose your passphrase — and your recovery key, for a passkey vault — your encrypted API keys cannot be recovered by anyone. We strongly advise regularly exporting backup PNGs, JSONs, or CHARX archives of any cards and lorebooks you care about.
            </p>
          </div>

          {/* Subsection 6: No Formal Security Audit */}
          <div>
            <h2 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted) flex items-center gap-2">
              <HelpCircle className="h-4 w-4 shrink-0 text-(--accent)" />
              No Formal Security Audit
            </h2>
            <p className="border-b border-(--line) px-4 pt-1 pb-4 text-[15px] leading-relaxed text-(--text)">
              PersonaKiln is an independent open-source project and has not undergone a formal third-party security audit. Cryptographic routines use standard WebCrypto primitives (AES-256-GCM, PBKDF2 with 600,000 iterations), but users should scope their trust accordingly.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

