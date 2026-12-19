// Every user-facing string, keyed by language. Only 繁中 (tw) is filled; cn and en fall back to it
// until they are translated. Code never holds Chinese text itself: it asks `t(lang, key)`.
import type { Lang } from '../core/types';

const tw = {
  'app.name': 'PoE2 征服者助手',
  'header.hint': '{toggle} 顯示／隱藏　拖曳標題列移動',
  'header.dragHint': '拖曳移動，雙擊回到敵方面板旁',
  'header.dragSettings': '拖曳移動，雙擊回到中間',
  'sheet.plan': '推薦陣型',
  'sheet.roster': '兵種庫',
  'plan.none': '還沒有敵方陣容。在世界地圖點開敵方據點後，按下面的按鈕或 {hotkey}。',
  'roster.none': '還沒有兵種清單。打開軍隊畫面後，按下面的按鈕或 {hotkey}。',
  'details.show': '▸ 推薦兵種・輔助兵種・避雷・敵方組成',
  'details.hide': '▾ 收起推薦兵種・輔助兵種・避雷・敵方組成',
  'header.settings': '設定',
  'analyze.button': '⟳ 分析',
  'analyze.big': '⟳ 分析目前畫面（{hotkey}）',
  'analyze.title': '截圖分析目前畫面，和 {hotkey} 相同：敵方軍隊畫面 → 推薦陣型；自己的軍隊畫面 → 更新兵種庫',
  'header.close': '關閉',

  'section.enemy': '敵方陣容',
  'section.enemyHint': '點格子可修正',
  'section.formation': '推薦陣型',
  'power.mine': '戰力 {n}',
  'power.mineHint': '陣型裡每個兵種全部投入時的戰力（數量 × 單位戰力），不含克制效果',
  'power.enemy': '戰力 {n}',
  'power.siege': '（⚒ {n}）',
  'power.siegeHint': '投石機占掉後排中間損失較大的那格後剩下的戰力：只放在那格的兵種放不進去，也放在別格的會移過去',
  'power.min': '開戰需求 {n}',
  'power.belowMin': '未達開戰需求',
  'siege.on': '⚒ 投石機',
  'siege.off': '無投石機',
  'siege.hint': '這場戰鬥需要投石機時，它會占用後排中間兩格的其中一格（隨機）。辨識錯了可以點這裡切換。',
  'siege.slot': '投石機可能占用這格',
  'section.recommended': '推薦兵種',
  'section.supports': '輔助兵種',
  'section.avoid': '避雷',
  'section.breakdown': '敵方組成',

  'row.back': 'II 後排',
  'row.front': 'I 前排',
  'slot.empty': '空',
  'slot.unsure': '辨識不確定，請確認',
  'slot.edit': '點擊修正',
  'list.empty': '（無）',
  'plan.unavailable': '無法計算推薦，請確認敵方陣容',

  'picker.title': '選擇兵種',
  'picker.search': '搜尋名稱或詞綴…',
  'picker.count': '數量',
  'picker.clear': '清空此格',
  'picker.done': '完成',
  'picker.noMatch': '沒有符合的兵種',

  'msg.noPanel': '請先打開敵方據點的面板（算克制）或軍隊畫面（記住你的兵種）再按熱鍵',
  'msg.frameMiss': '框選的範圍裡找不到敵方的 8 格兵種，請框大一點再試一次',
  'frame.ask': '畫面有打開卻認不出來？',
  'frame.button': '手動框選敵方面板',
  'frame.guide': '拖曳滑鼠框住敵方面板的 8 格兵種，放開就會分析。框一次後，這個解析度的敵方面板和軍隊畫面都會記住。按 Esc 取消。',
  'msg.captureFailed': '截圖失敗，請確認遊戲是視窗化全螢幕',
  'msg.notReady': '辨識模組尚未就緒',
  'msg.error': '發生錯誤，請再試一次',
  'msg.hotkeyFailed': '無法註冊熱鍵，已改回原本的設定',
  'msg.saved': '設定已儲存',

  'timing.total': '耗時 {ms} 毫秒',

  'settings.title': '設定',
  'settings.hotkey': '辨識熱鍵',
  'settings.hotkeyHint': '點擊欄位後按下新的組合鍵（需含 Ctrl / Alt / Shift 之一，或單獨的 F1–F12）。顯示／隱藏可按 Delete 清除。',
  'settings.toggleHotkey': '顯示／隱藏',
  'settings.noKey': '（無）',
  'settings.splitStacks': '同一兵種可分到多格（遊戲允許拆分部隊）',
  'option.minOwnedBefore': '只用數量至少',
  'option.minOwnedAfter': '隻的兵種',
  'settings.minOwned': '兵種數量至少',
  'settings.minOwnedHint': '兵種庫裡數量少於這個值的兵種不推薦。1 表示全部都用。',
  'roster.belowMin': '不足 {n}',
  'roster.summaryMin': '，其中 {kinds} 種有 {n} 隻以上，推薦只用這些',
  'slot.nextHint': '換一個：這格不用這個兵種，推薦下一個選擇',
  'slot.restoreHint': '還原這格原本的推薦',
  'slot.noMore': '沒有其他選擇',
  'slot.threat': '⚠ 弱點：同一排的{foe}{what}',
  'slot.mutualEven': '互剋：我方這格戰力 {mine} 高於對面 {theirs}，算打平',
  'slot.mutualLoss': '互剋：我方這格戰力 {mine} 不高於對面 {theirs}，沒有更好的兵種可換',
  'slot.next': '⟳ 換一個',
  'slot.restore': '↶ 還原',
  'card.notOwned': '沒有',
  'roster.summary': '已記住 {kinds} 種兵種，共 {total} 隻',
  'roster.hint': '包含你的軍隊、預備部隊與各將領的軍隊。推薦陣型只用這些兵種，數量太少的兵種可在推薦陣型分頁上方排除。兵種有變動時，打開軍隊畫面再按一次「⟳ 分析」或熱鍵。',
  'roster.clear': '清除兵種庫',
  'roster.clearConfirm': '確定清除？再按一次',
  'plan.needRoster': '還沒有兵種庫，無法排陣。推薦陣型只用你有的兵種排，請先到「兵種庫」記住你的兵種。',
  'plan.goRoster': '前往兵種庫 →',
  'settings.language': '語言',
  'settings.save': '儲存',
  'settings.cancel': '取消',


  'lang.tw': '繁體中文',
  'lang.cn': '简体中文（尚未提供）',
  'lang.en': 'English（尚未提供）',

  'tag.human': '人類',
  'tag.undead': '不死',
  'tag.beast': '野獸',
  'tag.gargantuan': '巨型',
  'tag.lightweight': '輕型',
  'tag.melee': '近戰',
  'tag.ranged': '遠程',

  'tray.show': '顯示結果',
  'tray.settings': '設定',
  'tray.autostart': '開機自動啟動',
  'tray.quit': '結束',
  'tray.update': '有新版本 v{version}，按此更新',
  'tray.updatePortable': '有新版本 v{version}，按此開啟下載頁',

  'settings.about': '版本',
  'edition.installed': '安裝版',
  'edition.portable': '免安裝版',
  'edition.dev': '開發版',
  'update.check': '檢查更新',
  'update.checking': '正在檢查更新…',
  'update.latest': '已是最新版本',
  'update.downloading': '正在下載 v{version}… {percent}%，下載完會自動重新啟動',
  'update.ready': 'v{version} 已下載好，正在重新啟動…',
  'update.available': '有新版本 v{version}',
  'update.error': '檢查更新失敗，請確認網路後再試一次',
  'update.unsupported': '開發版不檢查更新',
  'update.install': '立即更新',
  'update.download': '前往下載',
  'prompt.later': '稍後',
  'tray.tooltip': 'PoE2 征服者助手　熱鍵 {hotkey}',

  // Engine vocabulary. Terms follow the zh-TW client's own mod text (不潔魔法、目眩、鼓舞、振奮、無形、虹吸).
  // chip.*: the short label under a formation slot (a reason key or a buff).
  'chip.gargantuan': '剋巨型',
  'chip.undead': '剋不死',
  'chip.beast': '剋野獸',
  'chip.human': '剋人類',
  'chip.lightweight': '剋輕型',
  'chip.unholy': '免疫不潔魔法',
  'chip.ranged': '抗遠程',
  'chip.physical': '抗物理',
  'chip.daze': '免疫目眩',
  'chip.elem_vs_phys': '元素破物抗',
  'chip.vuln_fire': '火焰剋怕火',
  'chip.vuln_cold': '冰冷剋怕冰',
  'chip.vuln_lightning': '閃電剋怕電',
  'chip.fire': '抗火',
  'chip.cold': '抗冰',
  'chip.lightning': '抗電',
  'chip.snipe_back': '狙擊後排',
  'chip.double_hit': '兩次傷害',
  'chip.front_invigorate': '前方振奮',
  'chip.front_intangible': '前方無形',
  'chip.aligned_inspire': '同列鼓舞',
  'chip.aligned_siphon': '同列虹吸',
  'chip.adj_endurance': '相鄰耐力',
  'chip.adj_fire': '相鄰火焰強化',
  'chip.adj_lightning': '相鄰閃電強化',

  // reason.*: why a troop is recommended; {pct} is the enemy army share the reason answers.
  'reason.gargantuan': '對巨型部隊 +100% 傷害（敵方巨型佔 {pct}%）',
  'reason.undead': '對不死生物 +100% 傷害（敵方不死佔 {pct}%）',
  'reason.beast': '對野獸 +100% 傷害（敵方野獸佔 {pct}%）',
  'reason.human': '對人類 +100% 傷害（敵方人類佔 {pct}%）',
  'reason.lightweight': '對輕型部隊 +100% 傷害（敵方輕型佔 {pct}%）',
  'reason.unholy': '不受不潔魔法傷害（敵方 {pct}% 使用不潔魔法）',
  'reason.ranged': '承受遠程傷害少 75%（敵方遠程佔 {pct}%）',
  'reason.physical': '承受物理傷害大幅減少（敵方物理傷害佔 {pct}%）',
  'reason.daze': '無法被目眩（敵方 {pct}% 會使部隊目眩）',
  'reason.elem_vs_phys': '元素傷害不受物理減傷影響（敵方 {pct}% 有物理減傷）',
  'reason.vuln_fire': '對怕火的部隊 +100% 傷害（敵方怕火佔 {pct}%）',
  'reason.vuln_cold': '對怕冰的部隊 +100% 傷害（敵方怕冰佔 {pct}%）',
  'reason.vuln_lightning': '對怕電的部隊 +100% 傷害（敵方怕電佔 {pct}%）',
  'reason.snipe_back': '以距離較遠的敵方部隊為目標（敵方後排佔 {pct}%）',
  'reason.double_hit': '造成兩次傷害',

  // warning.*: why a troop is on the avoid list; {pct} is the share of the enemy army that beats it.
  'warning.human': '敵方 {pct}% 兵力對人類 +100% 傷害',
  'warning.undead': '敵方 {pct}% 兵力對不死生物 +100% 傷害',
  'warning.beast': '敵方 {pct}% 兵力對野獸 +100% 傷害',
  'warning.gargantuan': '敵方 {pct}% 兵力對巨型部隊 +100% 傷害',
  'warning.lightweight': '敵方 {pct}% 兵力對輕型部隊 +100% 傷害',
  'warning.melee': '敵方 {pct}% 兵力克制近戰',
  'warning.ranged': '敵方 {pct}% 兵力承受遠程傷害少 75%',
  'warning.unholy': '敵方 {pct}% 兵力不受不潔魔法傷害',
  'warning.physical': '敵方 {pct}% 兵力大幅減少物理傷害',
  'warning.vuln_fire': '此兵種怕火，敵方 {pct}% 兵力用火焰攻擊',
  'warning.vuln_cold': '此兵種怕冰，敵方 {pct}% 兵力用冰冷攻擊',
  'warning.vuln_lightning': '此兵種怕電，敵方 {pct}% 兵力用閃電攻擊',
  'warning.fire': '敵方 {pct}% 兵力抗火',
  'warning.cold': '敵方 {pct}% 兵力抗冰',
  'warning.lightning': '敵方 {pct}% 兵力抗電',

  // buff.*: what a support troop gives, for the supports list.
  'buff.front_invigorate': '前方的友軍受到振奮',
  'buff.front_intangible': '前方的友軍為無形',
  'buff.aligned_inspire': '與此部隊對齊的友軍受到鼓舞',
  'buff.aligned_siphon': '與此部隊對齊的敵方部隊受到虹吸',
  'buff.adj_endurance': '相鄰的友軍擁有耐力',
  'buff.adj_fire': '以火焰傷害強化相鄰的近戰部隊',
  'buff.adj_lightning': '以閃電傷害強化相鄰的近戰部隊',
} as const;

export type StringKey = keyof typeof tw;
export type Strings = Record<StringKey, string>;

const TABLES: Record<Lang, Partial<Strings>> = { tw, cn: {}, en: {} };

export function t(lang: Lang, key: StringKey, vars?: Record<string, string | number>): string {
  let s = TABLES[lang][key] ?? tw[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export type NoteKind = 'chip' | 'reason' | 'warning' | 'buff';

/** Text for an engine key (reason, warning, buff or formation chip); an unknown key is shown as is, never hidden. */
export function noteText(lang: Lang, kind: NoteKind, key: string, weight?: number): string {
  const k = `${kind}.${key}` as StringKey;
  return k in tw ? t(lang, k, { pct: Math.round((weight ?? 0) * 100) }) : key;
}

export const STRING_KEYS = Object.keys(tw) as StringKey[];
