/**
 * ============================================================
 *  交通安全運動 参加設定・管理アプリ
 * ============================================================
 *  - 運動期間（10日間）の設定と平日自動抽出
 *  - 日ごとの担当者割り当て管理
 *  - 社員マスタの管理（追加・削除）
 *  - 各社員の参加日数サマリーとランキング
 *  - localStorage によるデータ永続化
 *  - レスポンシブ対応（スマホ・タブレット・PC）
 * ============================================================
 */

import { useState, useEffect, useCallback, useMemo } from 'react'

// ----- lucide-react アイコン -----
import {
  Shield,
  UserPlus,
  Plus,
  Minus,
  Trophy,
  Medal,
  Users,
  Search,
  X,
  AlertCircle,
  CheckCircle,
  Trash2,
  Star,
  Crown,
  Building2,
  Calendar,
  CalendarDays,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Settings,
  Download,
  Copy,
  Check,
  UserCheck,
  UserMinus,
  Sparkles,
  Clock,
  FileText,
  CircleAlert,
} from 'lucide-react'

// ============================================================
//  ローカルストレージ操作
// ============================================================
const LOCAL_KEY = 'traffic_safety_app_data_v3'

const loadLocal = () => {
  try {
    const d = localStorage.getItem(LOCAL_KEY)
    return d ? JSON.parse(d) : null
  } catch {
    return null
  }
}

const saveLocal = (data) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(data))
  } catch {
    console.warn('ローカル保存に失敗しました')
  }
}

// ============================================================
//  日付ユーティリティ
// ============================================================
const WEEKDAY_NAMES = ['日', '月', '火', '水', '木', '金', '土']

/** 日付を YYYY-MM-DD 形式の文字列に変換 */
const toDateStr = (date) => {
  const d = new Date(date)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** YYYY-MM-DD から Date オブジェクトに変換 */
const fromDateStr = (str) => new Date(str + 'T00:00:00')

/** 日付のフォーマット：M月D日（曜日） */
const formatDate = (dateStr) => {
  const d = fromDateStr(dateStr)
  return `${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAY_NAMES[d.getDay()]}）`
}

/** 短い日付フォーマット：M/D（曜日） */
const formatDateShort = (dateStr) => {
  const d = fromDateStr(dateStr)
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAY_NAMES[d.getDay()]}）`
}

/** 土日かどうかを判定 */
const isWeekend = (date) => {
  const d = new Date(date)
  return d.getDay() === 0 || d.getDay() === 6
}

/** 2つの日付の間の全日を取得 */
const getDateRange = (startStr, endStr) => {
  const dates = []
  const start = fromDateStr(startStr)
  const end = fromDateStr(endStr)
  const current = new Date(start)
  while (current <= end) {
    dates.push(toDateStr(current))
    current.setDate(current.getDate() + 1)
  }
  return dates
}

/** 平日のみを抽出（土日＋祝日を除外） */
const getWeekdays = (startStr, endStr, excludeDates = []) => {
  return getDateRange(startStr, endStr).filter(
    (d) => !isWeekend(d) && !excludeDates.includes(d)
  )
}

// ============================================================
//  初期データ（春・秋の交通安全運動）
// ============================================================
const INITIAL_STAFF = [
  '佐藤', '白井', '佐藤（直）', '荒堀', '石塚', '伏見',
  '吉村', '坪井', '宮澤', '服部', '松浦', '石川', '小野田', '岡田', '加藤（慶）',
  '堀﨑', '伊藤', '丹羽', '木村', '長島', '木戸脇', '梶田',
]

/** 空のキャンペーンテンプレート */
const createEmptyCampaign = (id, title, startDate, endDate, excludeDates = []) => ({
  id,
  title,
  startDate,
  endDate,
  activityTime: '午前8時より',
  reportNote: 'kintone（ISO活動報告一覧）に登録',
  staff: [...INITIAL_STAFF],
  excludeDates,
  assignments: {},
})

// 秋の交通安全運動（サンプルデータ入り）
const AUTUMN_CAMPAIGN = {
  id: 'autumn_2025',
  title: '秋の交通安全運動',
  startDate: '2025-09-21',
  endDate: '2025-09-30',
  activityTime: '午前8時より',
  reportNote: 'kintone（ISO活動報告一覧）に登録',
  staff: INITIAL_STAFF,
  excludeDates: ['2025-09-23'],
  assignments: {
    '2025-09-22': ['佐藤', '白井', '佐藤（直）', '荒堀', '石塚', '伏見'],
    '2025-09-24': ['佐藤', '吉村', '坪井', '宮澤', '服部', '松浦', '石川', '小野田', '岡田', '加藤（慶）'],
    '2025-09-25': ['堀﨑', '佐藤', '伊藤', '丹羽', '木村', '長島', '木戸脇', '梶田'],
    '2025-09-26': ['佐藤', '宮澤', '服部', '松浦', '小野田', '岡田', '荒堀', '堀﨑', '伏見'],
    '2025-09-29': ['堀﨑', '吉村', '佐藤', '佐藤（直）', '白井', '石塚', '坪井'],
    '2025-09-30': ['佐藤', '伊藤', '丹羽', '木村', '長島', '木戸脇', '梶田', '石川', '加藤（慶）'],
  },
}

// 春の交通安全運動（次回用テンプレート）
const SPRING_CAMPAIGN = createEmptyCampaign(
  'spring_2026',
  '春の交通安全運動',
  '2026-04-06',
  '2026-04-15',
  []
)

/** アプリ全体の初期データ（複数キャンペーン対応） */
const INITIAL_APP_DATA = {
  activeCampaignId: 'autumn_2025',
  campaigns: [AUTUMN_CAMPAIGN, SPRING_CAMPAIGN],
}

// ============================================================
//  トースト通知
// ============================================================
function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000)
    return () => clearTimeout(t)
  }, [onClose])

  const bg = type === 'success' ? 'bg-emerald-500' : type === 'error' ? 'bg-red-500' : 'bg-blue-500'
  const Icon = type === 'success' ? CheckCircle : type === 'error' ? AlertCircle : Sparkles

  return (
    <div className={`animate-fade-in-up fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl ${bg} px-5 py-3 text-white shadow-2xl`}>
      <Icon size={20} />
      <span className="text-sm font-medium">{message}</span>
      <button onClick={onClose} className="ml-2 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"><X size={16} /></button>
    </div>
  )
}

// ============================================================
//  タブボタン
// ============================================================
function TabButton({ active, icon: Icon, label, onClick, badge }) {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
        active
          ? 'bg-white text-blue-600 shadow-md shadow-blue-100/50'
          : 'text-gray-500 hover:text-gray-700 hover:bg-white/50'
      }`}
    >
      <Icon size={18} />
      <span className="hidden sm:inline">{label}</span>
      {badge != null && (
        <span className={`absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${active ? 'bg-blue-500' : 'bg-gray-400'}`}>
          {badge}
        </span>
      )}
    </button>
  )
}

// ============================================================
//  キャンペーン設定パネル
// ============================================================
function CampaignSettings({ campaign, onChange, showToast }) {
  const [title, setTitle] = useState(campaign.title)
  const [startDate, setStartDate] = useState(campaign.startDate)
  const [endDate, setEndDate] = useState(campaign.endDate)
  const [activityTime, setActivityTime] = useState(campaign.activityTime)
  const [reportNote, setReportNote] = useState(campaign.reportNote)

  const weekdays = useMemo(() => getWeekdays(startDate, endDate, campaign.excludeDates || []), [startDate, endDate, campaign.excludeDates])
  const allDays = useMemo(() => getDateRange(startDate, endDate), [startDate, endDate])

  const handleSave = () => {
    onChange({
      ...campaign,
      title,
      startDate,
      endDate,
      activityTime,
      reportNote,
    })
    showToast('運動設定を保存しました')
  }

  return (
    <div className="space-y-6">
      {/* タイトル */}
      <div className="rounded-2xl bg-white border border-gray-100 p-6 shadow-sm">
        <h3 className="flex items-center gap-2 text-base font-bold text-gray-800 mb-4">
          <FileText size={18} className="text-blue-500" />
          運動の基本情報
        </h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-600 mb-1.5">運動名</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border-2 border-gray-200 px-4 py-3 text-gray-800 transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
              placeholder="例：秋の交通安全運動"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-600 mb-1.5">開始日</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border-2 border-gray-200 px-4 py-3 text-gray-800 transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-600 mb-1.5">終了日</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border-2 border-gray-200 px-4 py-3 text-gray-800 transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-600 mb-1.5">実施時間</label>
              <input
                type="text"
                value={activityTime}
                onChange={(e) => setActivityTime(e.target.value)}
                className="w-full rounded-xl border-2 border-gray-200 px-4 py-3 text-gray-800 transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
                placeholder="例：午前8時より"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-600 mb-1.5">活動報告先</label>
              <input
                type="text"
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                className="w-full rounded-xl border-2 border-gray-200 px-4 py-3 text-gray-800 transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
                placeholder="例：kintone（ISO活動報告一覧）に登録"
              />
            </div>
          </div>
        </div>

        {/* 期間サマリー */}
        <div className="mt-5 rounded-xl bg-blue-50 p-4 flex items-start gap-3">
          <CalendarDays size={20} className="text-blue-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-blue-700">
            <p className="font-semibold">
              全{allDays.length}日間 → 平日{weekdays.length}日間（土日祝を除く）
            </p>
            <p className="mt-1 text-blue-600">
              {weekdays.map((d) => formatDateShort(d)).join('、')}
            </p>
          </div>
        </div>

        <button
          onClick={handleSave}
          className="mt-5 w-full sm:w-auto rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 px-8 py-3 font-semibold text-white shadow-lg shadow-blue-200/50 transition-all hover:from-blue-600 hover:to-blue-700 cursor-pointer"
        >
          設定を保存
        </button>
      </div>
    </div>
  )
}

// ============================================================
//  スケジュール管理パネル（日ごとの担当者割り当て）
// ============================================================
function SchedulePanel({ campaign, onChange, showToast }) {
  const weekdays = useMemo(() => getWeekdays(campaign.startDate, campaign.endDate, campaign.excludeDates || []), [campaign.startDate, campaign.endDate, campaign.excludeDates])
  const [selectedDate, setSelectedDate] = useState(weekdays[0] || '')
  const [searchQuery, setSearchQuery] = useState('')

  // 選択中の日付の担当者リスト
  const assignedStaff = campaign.assignments[selectedDate] || []

  // 未割り当ての社員
  const unassignedStaff = campaign.staff.filter((s) => !assignedStaff.includes(s))

  // フィルター済みの未割り当て社員
  const filteredUnassigned = searchQuery
    ? unassignedStaff.filter((s) => s.toLowerCase().includes(searchQuery.toLowerCase()))
    : unassignedStaff

  /** 担当者を追加 */
  const addAssignment = (staffName) => {
    const newAssignments = { ...campaign.assignments }
    const current = newAssignments[selectedDate] || []
    newAssignments[selectedDate] = [...current, staffName]
    onChange({ ...campaign, assignments: newAssignments })
  }

  /** 担当者を削除 */
  const removeAssignment = (staffName) => {
    const newAssignments = { ...campaign.assignments }
    const current = newAssignments[selectedDate] || []
    newAssignments[selectedDate] = current.filter((s) => s !== staffName)
    onChange({ ...campaign, assignments: newAssignments })
  }

  /** 全社員を一括割り当て */
  const assignAll = () => {
    const newAssignments = { ...campaign.assignments }
    newAssignments[selectedDate] = [...campaign.staff]
    onChange({ ...campaign, assignments: newAssignments })
    showToast('全社員を割り当てました')
  }

  /** 全社員を一括解除 */
  const clearAll = () => {
    const newAssignments = { ...campaign.assignments }
    newAssignments[selectedDate] = []
    onChange({ ...campaign, assignments: newAssignments })
    showToast('割り当てをクリアしました')
  }

  return (
    <div className="space-y-6">
      {/* 日付カードのスクロール */}
      <div className="rounded-2xl bg-white border border-gray-100 p-4 shadow-sm">
        <h3 className="flex items-center gap-2 text-sm font-bold text-gray-600 mb-3">
          <Calendar size={16} className="text-blue-500" />
          実施日を選択
        </h3>
        <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
          {weekdays.map((d) => {
            const date = fromDateStr(d)
            const assigned = (campaign.assignments[d] || []).length
            const isSelected = d === selectedDate

            return (
              <button
                key={d}
                onClick={() => setSelectedDate(d)}
                className={`flex-shrink-0 flex flex-col items-center rounded-xl px-4 py-3 transition-all cursor-pointer min-w-[5rem] ${
                  isSelected
                    ? 'bg-blue-500 text-white shadow-lg shadow-blue-200/60 scale-105'
                    : 'bg-gray-50 text-gray-600 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                <span className={`text-[10px] font-semibold uppercase ${isSelected ? 'text-blue-100' : 'text-gray-400'}`}>
                  {WEEKDAY_NAMES[date.getDay()]}曜
                </span>
                <span className="text-lg font-bold mt-0.5">
                  {date.getMonth() + 1}/{date.getDate()}
                </span>
                <span className={`mt-1 text-[10px] font-medium rounded-full px-2 py-0.5 ${
                  isSelected
                    ? 'bg-blue-400/50 text-white'
                    : assigned > 0
                      ? 'bg-emerald-100 text-emerald-600'
                      : 'bg-gray-100 text-gray-400'
                }`}>
                  {assigned}名
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {selectedDate && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 左: 割り当て済み担当者 */}
          <div className="rounded-2xl bg-white border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="flex items-center gap-2 text-base font-bold text-gray-800">
                <UserCheck size={18} className="text-emerald-500" />
                {formatDate(selectedDate)} の担当者
                <span className="text-sm font-normal text-gray-400">({assignedStaff.length}名)</span>
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={assignAll}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  全員追加
                </button>
                <button
                  onClick={clearAll}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-500 bg-red-50 hover:bg-red-100 transition-colors cursor-pointer"
                >
                  クリア
                </button>
              </div>
            </div>

            {assignedStaff.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-gray-200 p-8 text-center">
                <Users size={32} className="mx-auto mb-2 text-gray-300" />
                <p className="text-sm text-gray-400">担当者が割り当てられていません</p>
                <p className="text-xs text-gray-300 mt-1">右のリストから追加してください →</p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {assignedStaff.map((name) => (
                  <div
                    key={name}
                    className="group flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 pl-3.5 pr-2 py-1.5 text-sm font-medium text-emerald-700 transition-all hover:bg-emerald-100"
                  >
                    <span>{name}</span>
                    <button
                      onClick={() => removeAssignment(name)}
                      className="flex h-5 w-5 items-center justify-center rounded-full text-emerald-400 opacity-40 group-hover:opacity-100 hover:bg-emerald-200 hover:text-emerald-600 transition-all cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 右: 未割り当て社員リスト */}
          <div className="rounded-2xl bg-white border border-gray-100 p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-gray-800 mb-3">
              <UserPlus size={18} className="text-blue-500" />
              社員を追加
              <span className="text-sm font-normal text-gray-400">({unassignedStaff.length}名)</span>
            </h3>

            {/* 検索 */}
            <div className="relative mb-3">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="名前で検索…"
                className="w-full rounded-xl border-2 border-gray-200 bg-gray-50 py-2 pl-9 pr-4 text-sm transition-all focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-100"
              />
            </div>

            {filteredUnassigned.length === 0 ? (
              <div className="rounded-xl bg-gray-50 p-6 text-center">
                <CheckCircle size={24} className="mx-auto mb-2 text-emerald-400" />
                <p className="text-sm text-gray-500">
                  {searchQuery ? '該当者がいません' : '全員割り当て済み 🎉'}
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto">
                {filteredUnassigned.map((name) => (
                  <button
                    key={name}
                    onClick={() => addAssignment(name)}
                    className="flex items-center gap-1.5 rounded-full bg-gray-50 border border-gray-200 px-3.5 py-1.5 text-sm font-medium text-gray-600 transition-all hover:bg-blue-50 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>{name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
//  スタッフ管理パネル
// ============================================================
function StaffPanel({ campaign, onChange, showToast }) {
  const [newName, setNewName] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // 各社員の参加日数を集計
  const staffStats = useMemo(() => {
    const stats = {}
    campaign.staff.forEach((name) => {
      stats[name] = { name, days: 0, dates: [] }
    })
    Object.entries(campaign.assignments).forEach(([date, names]) => {
      names.forEach((name) => {
        if (stats[name]) {
          stats[name].days += 1
          stats[name].dates.push(date)
        }
      })
    })
    return Object.values(stats).sort((a, b) => b.days - a.days)
  }, [campaign])

  const filteredStaff = searchQuery
    ? staffStats.filter((s) => s.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : staffStats

  /** 社員を追加 */
  const addStaff = (e) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    if (campaign.staff.includes(name)) {
      showToast(`${name} は既に登録されています`, 'error')
      return
    }
    onChange({ ...campaign, staff: [...campaign.staff, name] })
    setNewName('')
    showToast(`${name} を追加しました`)
  }

  /** 社員を削除 */
  const removeStaff = (name) => {
    if (!window.confirm(`${name} を名簿から削除しますか？\n※すべての日付の割り当ても解除されます`)) return

    // 名簿から削除
    const newStaff = campaign.staff.filter((s) => s !== name)

    // 割り当てからも削除
    const newAssignments = {}
    Object.entries(campaign.assignments).forEach(([date, names]) => {
      newAssignments[date] = names.filter((n) => n !== name)
    })

    onChange({ ...campaign, staff: newStaff, assignments: newAssignments })
    showToast(`${name} を削除しました`)
  }

  // 最大参加日数（バーの幅計算用）
  const maxDays = Math.max(...staffStats.map((s) => s.days), 1)

  return (
    <div className="space-y-6">
      {/* 社員追加フォーム */}
      <div className="rounded-2xl bg-white border border-gray-100 p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-base font-bold text-gray-800 mb-4">
          <UserPlus size={18} className="text-blue-500" />
          新しい社員を追加
        </h3>
        <form onSubmit={addStaff} className="flex gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="氏名を入力…"
            className="flex-1 rounded-xl border-2 border-gray-200 px-4 py-2.5 text-sm transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-200/50 transition-all hover:from-blue-600 hover:to-blue-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus size={16} />
          </button>
        </form>
      </div>

      {/* 社員リスト（参加日数付き） */}
      <div className="rounded-2xl bg-white border border-gray-100 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-gray-800">
            <Users size={18} className="text-blue-500" />
            社員一覧
            <span className="text-sm font-normal text-gray-400">({campaign.staff.length}名)</span>
          </h3>

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="検索…"
              className="rounded-xl border-2 border-gray-200 bg-gray-50 py-2 pl-9 pr-4 text-sm w-40 sm:w-56 transition-all focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="space-y-2">
          {filteredStaff.map((s, index) => (
            <div
              key={s.name}
              className="group flex items-center gap-3 rounded-xl px-4 py-3 transition-all hover:bg-gray-50"
            >
              {/* ランクバッジ */}
              <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                index === 0 && s.days > 0 ? 'bg-amber-100 text-amber-600' :
                index === 1 && s.days > 0 ? 'bg-slate-100 text-slate-500' :
                index === 2 && s.days > 0 ? 'bg-orange-100 text-orange-500' :
                'bg-gray-50 text-gray-400'
              }`}>
                {index < 3 && s.days > 0 ? (
                  index === 0 ? <Crown size={14} /> : <Medal size={14} />
                ) : (
                  <span>#{index + 1}</span>
                )}
              </div>

              {/* 名前 */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-800">{s.name}</p>
                {s.dates.length > 0 && (
                  <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                    {s.dates.map((d) => formatDateShort(d)).join('、')}
                  </p>
                )}
              </div>

              {/* 参加日数バー */}
              <div className="hidden sm:flex items-center gap-2 w-36">
                <div className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      s.days > 0 ? 'bg-gradient-to-r from-blue-400 to-emerald-400' : ''
                    }`}
                    style={{ width: `${(s.days / maxDays) * 100}%` }}
                  />
                </div>
                <span className="text-xs font-bold text-gray-600 w-8 text-right">{s.days}日</span>
              </div>

              {/* モバイル用日数 */}
              <span className="sm:hidden text-xs font-bold text-blue-500 bg-blue-50 rounded-lg px-2 py-1">
                {s.days}日
              </span>

              {/* 削除 */}
              <button
                onClick={() => removeStaff(s.name)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-300 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-400 transition-all cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ============================================================
//  一覧表示（全日程のスケジュール一覧）
// ============================================================
function OverviewPanel({ campaign }) {
  const weekdays = useMemo(() => getWeekdays(campaign.startDate, campaign.endDate, campaign.excludeDates || []), [campaign.startDate, campaign.endDate, campaign.excludeDates])

  const [copied, setCopied] = useState(false)

  /** テキスト形式でコピー */
  const copyAsText = () => {
    let text = `${campaign.title}の実施について\n\n`
    text += `活動期間：${formatDate(campaign.startDate)} ～ ${formatDate(campaign.endDate)} の期間中${weekdays.length}日間\n`
    text += `実施時間：各日 ${campaign.activityTime}\n`
    text += `活動報告：活動後、必ず${campaign.reportNote}してください。\n\n`
    text += `【担当者一覧】\n\n`

    weekdays.forEach((d) => {
      const assigned = campaign.assignments[d] || []
      text += `${formatDate(d)}\n`
      text += assigned.length > 0 ? assigned.join('、') : '（未割り当て）'
      text += '\n\n'
    })

    text += `※名簿に記載のない方の積極的な参加も歓迎します。\n`
    text += `※各現場においても必ず実施してください。\n`

    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  // 参加日数ランキング
  const ranking = useMemo(() => {
    const stats = {}
    campaign.staff.forEach((name) => { stats[name] = 0 })
    Object.values(campaign.assignments).forEach((names) => {
      names.forEach((name) => { if (stats[name] != null) stats[name] += 1 })
    })
    return Object.entries(stats)
      .map(([name, days]) => ({ name, days }))
      .sort((a, b) => b.days - a.days)
  }, [campaign])

  const top3 = ranking.slice(0, 3)

  return (
    <div className="space-y-6">
      {/* ランキングカード */}
      {top3.length > 0 && top3[0].days > 0 && (
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-gray-800 mb-4">
            <Trophy size={18} className="text-amber-500" />
            参加日数ランキング TOP 3
          </h3>
          <div className="grid gap-4 sm:grid-cols-3">
            {top3.map((person, i) => {
              const config = [
                { gradient: 'from-amber-400 via-yellow-300 to-amber-500', border: 'border-amber-300', ring: 'ring-amber-300/40', label: '🥇 1位', icon: <Crown size={24} className="text-amber-600" /> },
                { gradient: 'from-slate-300 via-gray-200 to-slate-400', border: 'border-slate-300', ring: 'ring-slate-300/40', label: '🥈 2位', icon: <Medal size={22} className="text-slate-500" /> },
                { gradient: 'from-orange-300 via-amber-200 to-orange-400', border: 'border-orange-300', ring: 'ring-orange-300/40', label: '🥉 3位', icon: <Medal size={20} className="text-orange-600" /> },
              ][i]

              return (
                <div
                  key={person.name}
                  className={`animate-fade-in-up rounded-2xl border-2 ${config.border} bg-gradient-to-br ${config.gradient} p-5 shadow-xl ring-4 ${config.ring} transition-all hover:scale-[1.03]`}
                  style={{ animationDelay: `${i * 100}ms` }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-base font-bold text-gray-800">{config.label}</span>
                    {config.icon}
                  </div>
                  <h4 className="text-xl font-bold text-gray-900">{person.name}</h4>
                  <p className="mt-2">
                    <span className="text-3xl font-extrabold text-gray-900">{person.days}</span>
                    <span className="text-sm font-medium text-gray-600 ml-1">日参加</span>
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* スケジュール一覧 + コピーボタン */}
      <div className="rounded-2xl bg-white border border-gray-100 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-gray-800">
            <CalendarCheck size={18} className="text-blue-500" />
            スケジュール一覧
          </h3>
          <button
            onClick={copyAsText}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
              copied
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                : 'bg-gray-50 text-gray-600 border border-gray-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200'
            }`}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'コピー完了！' : 'テキストをコピー'}
          </button>
        </div>

        {/* 基本情報 */}
        <div className="rounded-xl bg-gradient-to-r from-blue-50 to-emerald-50 p-4 mb-5 border border-blue-100">
          <h4 className="text-lg font-bold text-gray-800 mb-2">{campaign.title}</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
            <div className="flex items-center gap-2 text-gray-600">
              <CalendarDays size={14} className="text-blue-500" />
              <span>{formatDate(campaign.startDate)} ～ {formatDate(campaign.endDate)}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-600">
              <Clock size={14} className="text-blue-500" />
              <span>{campaign.activityTime}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-600">
              <CalendarCheck size={14} className="text-blue-500" />
              <span>平日{weekdays.length}日間実施</span>
            </div>
          </div>
        </div>

        {/* 日ごとの担当者リスト */}
        <div className="space-y-4">
          {weekdays.map((d) => {
            const assigned = campaign.assignments[d] || []
            return (
              <div key={d} className="rounded-xl border border-gray-100 overflow-hidden">
                <div className={`flex items-center justify-between px-4 py-3 ${
                  assigned.length > 0 ? 'bg-gray-50' : 'bg-red-50'
                }`}>
                  <span className="text-sm font-bold text-gray-800">
                    📅 {formatDate(d)}
                  </span>
                  <span className={`text-xs font-semibold rounded-full px-2.5 py-0.5 ${
                    assigned.length > 0
                      ? 'bg-emerald-100 text-emerald-600'
                      : 'bg-red-100 text-red-500'
                  }`}>
                    {assigned.length > 0 ? `${assigned.length}名` : '未割当'}
                  </span>
                </div>
                <div className="px-4 py-3">
                  {assigned.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {assigned.map((name) => (
                        <span key={name} className="rounded-full bg-blue-50 border border-blue-100 px-3 py-1 text-sm text-blue-700 font-medium">
                          {name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 flex items-center gap-1.5">
                      <CircleAlert size={14} />
                      担当者が割り当てられていません
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* 注意事項 */}
        <div className="mt-5 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-700">
          <p>※ 名簿に記載のない方の積極的な参加も歓迎します。</p>
          <p>※ 各現場においても必ず実施してください。</p>
          <p>※ 活動後、必ず{campaign.reportNote}してください。</p>
        </div>
      </div>
    </div>
  )
}

// ============================================================
//  メインアプリ（複数キャンペーン対応）
// ============================================================
export default function App() {
  // appData: { activeCampaignId, campaigns: [...] }
  const [appData, setAppData] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')

  const [toast, setToast] = useState(null)
  const [showNewCampaignForm, setShowNewCampaignForm] = useState(false)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
  }, [])

  // ----- データの読み込み -----
  useEffect(() => {
    const local = loadLocal()
    setAppData(local || INITIAL_APP_DATA)
  }, [])

  // ----- 現在のキャンペーン -----
  const campaign = useMemo(() => {
    if (!appData) return null
    return appData.campaigns.find((c) => c.id === appData.activeCampaignId) || appData.campaigns[0]
  }, [appData])

  // ----- アプリデータの保存 -----
  const saveAppData = useCallback(
    (newData) => {
      setAppData(newData)
      saveLocal(newData)
    },
    []
  )

  // ----- キャンペーンを更新 -----
  const updateCampaign = useCallback(
    (newCampaign) => {
      if (!appData) return
      const newCampaigns = appData.campaigns.map((c) =>
        c.id === newCampaign.id ? newCampaign : c
      )
      saveAppData({ ...appData, campaigns: newCampaigns })
    },
    [appData, saveAppData]
  )

  // ----- キャンペーン切り替え -----
  const switchCampaign = useCallback(
    (campaignId) => {
      if (!appData) return
      saveAppData({ ...appData, activeCampaignId: campaignId })
      setActiveTab('overview')
    },
    [appData, saveAppData]
  )

  // ----- 新規キャンペーン追加 -----
  const addCampaign = useCallback(
    (title, startDate, endDate) => {
      if (!appData) return
      const id = `campaign_${Date.now()}`
      const newCampaign = createEmptyCampaign(id, title, startDate, endDate)
      saveAppData({
        activeCampaignId: id,
        campaigns: [...appData.campaigns, newCampaign],
      })
      setShowNewCampaignForm(false)
      setActiveTab('settings')
      showToast(`「${title}」を作成しました`)
    },
    [appData, saveAppData, showToast]
  )

  // ----- キャンペーン削除 -----
  const deleteCampaign = useCallback(
    (campaignId) => {
      if (!appData || appData.campaigns.length <= 1) {
        showToast('最低1つのキャンペーンが必要です', 'error')
        return
      }
      const target = appData.campaigns.find((c) => c.id === campaignId)
      if (!window.confirm(`「${target?.title}」を削除しますか？`)) return

      const newCampaigns = appData.campaigns.filter((c) => c.id !== campaignId)
      const newActiveId = appData.activeCampaignId === campaignId
        ? newCampaigns[0].id
        : appData.activeCampaignId

      saveAppData({ activeCampaignId: newActiveId, campaigns: newCampaigns })
      showToast(`「${target?.title}」を削除しました`)
    },
    [appData, saveAppData, showToast]
  )

  // ----- 統計 -----
  const stats = useMemo(() => {
    if (!campaign) return { days: 0, totalAssignments: 0, staffCount: 0 }

    const weekdays = getWeekdays(campaign.startDate, campaign.endDate, campaign.excludeDates || [])
    const totalAssignments = Object.values(campaign.assignments).reduce(
      (sum, arr) => sum + arr.length, 0
    )

    return {
      days: weekdays.length,
      totalAssignments,
      staffCount: campaign.staff.length,
    }
  }, [campaign])

  if (!appData || !campaign) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="h-8 w-8 mx-auto mb-3 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
          <p className="text-sm text-gray-500">読み込み中…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-50">
      {/* ===== ヘッダー ===== */}
      <header className="sticky top-0 z-30 border-b border-white/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-emerald-500 shadow-lg shadow-blue-200/50">
              <Shield size={22} className="text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-gray-800 leading-tight sm:text-lg">
                交通安全運動
              </h1>
              <p className="text-[11px] text-gray-400">参加設定・管理アプリ</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* キャンペーン切り替え */}
            <select
              value={campaign.id}
              onChange={(e) => switchCampaign(e.target.value)}
              className="rounded-xl border-2 border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100 cursor-pointer max-w-[200px]"
            >
              {appData.campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* 統計 */}
        <div className="mb-6 grid grid-cols-3 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-white p-4 sm:p-5 shadow-sm border border-gray-100">
            <div className="flex items-center gap-1.5 text-gray-500 mb-1.5">
              <CalendarDays size={16} />
              <span className="text-xs font-medium">実施日数</span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-gray-800">{stats.days}<span className="text-sm font-medium text-gray-400 ml-0.5">日</span></p>
          </div>
          <div className="rounded-2xl bg-white p-4 sm:p-5 shadow-sm border border-gray-100">
            <div className="flex items-center gap-1.5 text-gray-500 mb-1.5">
              <Users size={16} />
              <span className="text-xs font-medium">登録社員数</span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-blue-600">{stats.staffCount}<span className="text-sm font-medium text-gray-400 ml-0.5">名</span></p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-blue-500 to-emerald-500 p-4 sm:p-5 shadow-lg shadow-blue-200/40 text-white">
            <div className="flex items-center gap-1.5 text-blue-100 mb-1.5">
              <UserCheck size={16} />
              <span className="text-xs font-medium">延べ参加数</span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold">{stats.totalAssignments}<span className="text-sm font-medium text-blue-100 ml-0.5">人日</span></p>
          </div>
        </div>

        {/* タブ切り替え */}
        <div className="mb-6 flex gap-1 rounded-2xl bg-gray-100/80 p-1.5">
          <TabButton active={activeTab === 'overview'} icon={CalendarCheck} label="一覧" onClick={() => setActiveTab('overview')} />
          <TabButton active={activeTab === 'schedule'} icon={Calendar} label="日程管理" onClick={() => setActiveTab('schedule')} />
          <TabButton active={activeTab === 'staff'} icon={Users} label="社員管理" onClick={() => setActiveTab('staff')} badge={stats.staffCount} />
          <TabButton active={activeTab === 'settings'} icon={Settings} label="設定" onClick={() => setActiveTab('settings')} />
        </div>

        {/* タブコンテンツ */}
        {activeTab === 'overview' && (
          <OverviewPanel campaign={campaign} />
        )}
        {activeTab === 'schedule' && (
          <SchedulePanel campaign={campaign} onChange={updateCampaign} showToast={showToast} />
        )}
        {activeTab === 'staff' && (
          <StaffPanel campaign={campaign} onChange={updateCampaign} showToast={showToast} />
        )}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <CampaignSettings campaign={campaign} onChange={updateCampaign} showToast={showToast} />

            {/* キャンペーン管理 */}
            <div className="rounded-2xl bg-white border border-gray-100 p-6 shadow-sm">
              <h3 className="flex items-center gap-2 text-base font-bold text-gray-800 mb-4">
                <CalendarDays size={18} className="text-blue-500" />
                キャンペーン管理（春・秋）
              </h3>

              <div className="space-y-3 mb-4">
                {appData.campaigns.map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between rounded-xl p-4 transition-all ${
                      c.id === campaign.id
                        ? 'bg-blue-50 border-2 border-blue-200'
                        : 'bg-gray-50 border border-gray-100'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        c.title.includes('春') ? 'bg-pink-100 text-pink-500' : 'bg-orange-100 text-orange-500'
                      }`}>
                        {c.title.includes('春') ? '🌸' : '🍂'}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-800">{c.title}</p>
                        <p className="text-xs text-gray-400">
                          {formatDate(c.startDate)} ～ {formatDate(c.endDate)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.id !== campaign.id && (
                        <button
                          onClick={() => switchCampaign(c.id)}
                          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-200"
                        >
                          切り替え
                        </button>
                      )}
                      {c.id === campaign.id && (
                        <span className="rounded-lg px-3 py-1.5 text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200">
                          表示中
                        </span>
                      )}
                      <button
                        onClick={() => deleteCampaign(c.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-300 hover:bg-red-50 hover:text-red-400 transition-all cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 新規キャンペーン追加 */}
              {showNewCampaignForm ? (
                <NewCampaignForm
                  onAdd={addCampaign}
                  onCancel={() => setShowNewCampaignForm(false)}
                />
              ) : (
                <button
                  onClick={() => setShowNewCampaignForm(true)}
                  className="flex items-center gap-2 rounded-xl border-2 border-dashed border-gray-300 px-4 py-3 text-sm font-semibold text-gray-500 w-full justify-center hover:border-blue-300 hover:text-blue-500 hover:bg-blue-50/50 transition-all cursor-pointer"
                >
                  <Plus size={16} />
                  新しいキャンペーンを追加
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* フッター */}
      <footer className="border-t border-gray-100 bg-white/60 py-6 mt-8">
        <p className="text-center text-xs text-gray-400">
          © {new Date().getFullYear()} 交通安全運動 参加管理アプリ — 安全第一 🚦
        </p>
      </footer>

      {/* トースト */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  )
}

// ============================================================
//  新規キャンペーン追加フォーム
// ============================================================
function NewCampaignForm({ onAdd, onCancel }) {
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!title.trim() || !startDate || !endDate) return
    onAdd(title.trim(), startDate, endDate)
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border-2 border-blue-200 bg-blue-50/50 p-4 space-y-3">
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="例：春の交通安全運動"
        className="w-full rounded-xl border-2 border-gray-200 px-4 py-2.5 text-sm bg-white transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
        autoFocus
      />
      <div className="grid grid-cols-2 gap-3">
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm bg-white transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm bg-white transition-all focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-xl border-2 border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
        >
          キャンセル
        </button>
        <button
          type="submit"
          disabled={!title.trim() || !startDate || !endDate}
          className="flex-1 rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-200/50 transition-all hover:from-blue-600 hover:to-blue-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          作成
        </button>
      </div>
    </form>
  )
}
