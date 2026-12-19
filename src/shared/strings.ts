// Every user-facing string, keyed by language. Only 繁中 (tw) is filled; cn and en fall back to it
// until they are translated. Code never holds Chinese text itself: it asks `t(lang, key)`.
import type { Lang } from '../core/types';

const tw = {
  'app.name': 'PoE2 征服者克制助手',
  'header.title': '克制建議',
  'header.hint': 'Esc 或再按一次熱鍵關閉　點擊格子可修正',
  'header.settings': '設定',
  'header.close': '關閉',

  'section.enemy': '敵方陣容',
  'section.formation': '推薦陣型',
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

  'msg.noPanel': '請先在地圖上打開敵方據點的面板再按熱鍵',
  'msg.captureFailed': '截圖失敗，請確認遊戲是視窗化全螢幕',
  'msg.notReady': '辨識模組尚未就緒',
  'msg.error': '發生錯誤，請再試一次',
  'msg.hotkeyFailed': '無法註冊熱鍵，已改回原本的設定',
  'msg.saved': '設定已儲存',

  'timing.total': '耗時 {ms} 毫秒',

  'settings.title': '設定',
  'settings.hotkey': '熱鍵',
  'settings.hotkeyHint': '點擊欄位後按下新的組合鍵（需含 Ctrl / Alt / Shift 之一）',
  'settings.faction': '我方陣營',
  'settings.excludeNeutral': '排除中立兵種',
  'settings.language': '語言',
  'settings.save': '儲存',
  'settings.cancel': '取消',

  'faction.all': '全部陣營',
  'faction.none': '中立',
  'faction.ezomyte': '艾茲麥',
  'faction.maraketh': '馬拉克斯',
  'faction.karui': '卡魯',
  'faction.sanguar': '桑古爾',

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
  'tray.tooltip': 'PoE2 征服者克制助手　熱鍵 {hotkey}',

  // Short chip text for a formation slot and the long text for the lists, per counter key.
  'key.gargantuan': '剋巨型',
  'key.undead': '剋不死',
  'key.beast': '剋野獸',
  'key.human': '剋人類',
  'key.lightweight': '剋輕型',
  'key.dmg_phys': '物理傷害',
  'key.dmg_fire': '火焰傷害',
  'key.dmg_cold': '冰冷傷害',
  'key.dmg_lightning': '閃電傷害',
  'key.dmg_unholy': '邪能傷害',
  'key.anti_ranged': '抗遠程',
  'key.phys_res': '物理減傷',
  'key.immune_unholy': '免疫邪能',
  'key.immune_daze': '免疫暈眩',
  'key.resist_lightning': '抗閃電',
  'key.daze_close': '暈近處',
  'key.daze_distant': '暈遠處',
  'key.snipe_back': '狙擊後排',
  'key.double_hit': '雙重打擊',
  'key.anti_block': '無視格擋',
  'key.reach': '長柄',
  'key.blood_bond': '血契',
  'key.lone': '孤狼',
  'key.undying': '不滅',
  'key.dies_after': '戰後死亡',
  'key.front_invigorate': '鼓舞前排',
  'key.front_intangible': '前排虛化',
  'key.aligned_inspire': '激勵同列',
  'key.aligned_siphon': '汲取同列敵人',
  'key.adj_endurance': '相鄰耐力',
  'key.adj_fire': '相鄰附火',
  'key.adj_lightning': '相鄰附電',

  'keylong.gargantuan': '對巨型部隊造成 100% 更多傷害',
  'keylong.undead': '對不死部隊造成 100% 更多傷害',
  'keylong.beast': '對野獸部隊造成 100% 更多傷害',
  'keylong.human': '對人類部隊造成 100% 更多傷害',
  'keylong.lightweight': '對輕型部隊造成 100% 更多傷害',
  'keylong.dmg_phys': '造成物理傷害',
  'keylong.dmg_fire': '造成火焰傷害（剋火焰弱點）',
  'keylong.dmg_cold': '造成冰冷傷害（剋冰冷弱點）',
  'keylong.dmg_lightning': '造成閃電傷害（剋閃電弱點）',
  'keylong.dmg_unholy': '使用邪能魔法',
  'keylong.anti_ranged': '受到敵方遠程傷害減少 75%',
  'keylong.phys_res': '受到的物理傷害大幅減少',
  'keylong.immune_unholy': '不受邪能魔法傷害',
  'keylong.immune_daze': '不會被暈眩',
  'keylong.resist_lightning': '抗閃電',
  'keylong.daze_close': '暈眩近處的敵方部隊',
  'keylong.daze_distant': '暈眩遠處的敵方部隊',
  'keylong.snipe_back': '攻擊遠處的敵方部隊',
  'keylong.double_hit': '造成兩次傷害',
  'keylong.anti_block': '相鄰敵人無法格擋',
  'keylong.reach': '攻擊距離有限但視為近戰',
  'keylong.blood_bond': '軍中每有一個吸血鬼，傷害與生命提高',
  'keylong.lone': '周圍沒有友軍時傷害與生命提高',
  'keylong.undying': '死亡後不會從軍隊中移除',
  'keylong.dies_after': '戰鬥結束時死亡',
  'keylong.front_invigorate': '前方友軍獲得鼓舞',
  'keylong.front_intangible': '前方友軍變為虛化',
  'keylong.aligned_inspire': '同列友軍獲得激勵',
  'keylong.aligned_siphon': '同列敵人被汲取',
  'keylong.adj_endurance': '相鄰友軍獲得耐力',
  'keylong.adj_fire': '為相鄰近戰部隊附加火焰傷害',
  'keylong.adj_lightning': '為相鄰近戰部隊附加閃電傷害',
} as const;

export type StringKey = keyof typeof tw;
export type Strings = Record<StringKey, string>;

const TABLES: Record<Lang, Partial<Strings>> = { tw, cn: {}, en: {} };

export function t(lang: Lang, key: StringKey, vars?: Record<string, string | number>): string {
  let s = TABLES[lang][key] ?? tw[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** Text for a reason/warning key from the engine; an unknown key is shown as is, never hidden. */
export function keyText(lang: Lang, key: string, long: boolean): string {
  const k = `${long ? 'keylong' : 'key'}.${key}` as StringKey;
  return k in tw ? t(lang, k) : key;
}

export const STRING_KEYS = Object.keys(tw) as StringKey[];
