import React, { useEffect, useState } from "react";

// ★★★ 品牌設定：只要改這裡就能換品牌名稱 ★★★
const BRAND = {
  zhName: "EVERWIN 撲克桌邊管理系統",
  enName: "EVERWIN Poker Table Manager",
  zhSubTitle:
    "中央牌桌時鐘＋9 座位上桌計時，適用於現場牌桌經理管理玩家時數與買籌碼紀錄。",
  enSubTitle:
    "Central table clock with 9-seat timing, designed for live table managers to track player time and buy-in records.",
};

type TimerStatus = "idle" | "running" | "paused";
type Lang = "zh" | "en";

interface SeatState {
  seatIndex: number;
  memberId: string | null;
  status: TimerStatus;
  startTime: number | null;
  elapsedMs: number;
  currentSessionStartText: string | null;
  lastBuyIn?: number | null;
  currentSessionBuyIn?: number | null;
  pausedSince?: number | null;
  totalPausedMs?: number;
  batchSelected: boolean; // 批次操作用 checkbox
}

interface PlayerSessionRecord {
  id: string;
  seatIndex: number;
  memberId: string;
  date: string;
  start: string;
  end: string;
  durationMs: number;
  buyIn?: number;
  restMs?: number;
}

interface TableState {
  status: TimerStatus;
  startTime: number | null;
  elapsedMs: number;
  openedAt: string | null;
  closedAt: string | null;
  lastClosedDurationMs: number; // 本局關桌時的總時間，用於 summary
}

interface TableBundle {
  id: number;
  name: string;
  tableState: TableState;
  seats: SeatState[];
  sessions: PlayerSessionRecord[];
}

const STORAGE_KEY = "pokerMultiTableStateV4";

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function getTodayString() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatCurrency(amount?: number | null) {
  if (amount == null) return "-";
  return amount.toLocaleString("en-US");
}

const createEmptySeats = (): SeatState[] =>
  Array.from({ length: 9 }).map((_, idx) => ({
    seatIndex: idx,
    memberId: null,
    status: "idle",
    startTime: null,
    elapsedMs: 0,
    currentSessionStartText: null,
    lastBuyIn: null,
    currentSessionBuyIn: null,
    pausedSince: null,
    totalPausedMs: 0,
    batchSelected: false,
  }));

const createDefaultTables = (): TableBundle[] => {
  return Array.from({ length: 4 }).map((_, idx) => ({
    id: idx,
    name: `Table ${idx + 1}`,
    tableState: {
      status: "idle",
      startTime: null,
      elapsedMs: 0,
      openedAt: null,
      closedAt: null,
      lastClosedDurationMs: 0,
    },
    seats: createEmptySeats(),
    sessions: [],
  }));
};

const TimerPage: React.FC = () => {
  const [tables, setTables] = useState<TableBundle[]>(() =>
    createDefaultTables()
  );
  const [currentTableIndex, setCurrentTableIndex] = useState(0);
  const [, setTick] = useState(0);
  const [lang, setLang] = useState<Lang>("zh");

  const today = getTodayString();

  const [editingSeatIndex, setEditingSeatIndex] = useState<number | null>(
    null
  );
  const [memberInput, setMemberInput] = useState<string>("");

  // 載入 localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          tables: TableBundle[];
          currentIndex: number;
        };
        if (parsed.tables && parsed.tables.length > 0) {
          setTables(parsed.tables);
          const idx =
            parsed.currentIndex >= 0 &&
            parsed.currentIndex < parsed.tables.length
              ? parsed.currentIndex
              : 0;
          setCurrentTableIndex(idx);
        }
      }
    } catch (e) {
      console.error("Failed to load multi-table state", e);
    }
  }, []);

  // 每 0.5 秒更新畫面
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 500);
    return () => clearInterval(id);
  }, []);

  // 存回 localStorage
  useEffect(() => {
    try {
      const persist = { tables, currentIndex: currentTableIndex };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persist));
    } catch (e) {
      console.error("Failed to save multi-table state", e);
    }
  }, [tables, currentTableIndex]);

  const currentTable = tables[currentTableIndex] ?? tables[0];

  if (!currentTable) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#020617",
          color: "#e5e7eb",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
        }}
      >
        無桌面資料，請重新整理頁面。
      </div>
    );
  }

  const updateCurrentTable = (updater: (tbl: TableBundle) => TableBundle) => {
    setTables((prev) =>
      prev.map((tbl, idx) =>
        idx === currentTableIndex ? updater(tbl) : tbl
      )
    );
  };

  // ------- 桌時計 -------

  const getTableDisplayMs = (tableState: TableState) => {
    let ms = tableState.elapsedMs;
    if (tableState.status === "running" && tableState.startTime) {
      ms += Date.now() - tableState.startTime;
    }
    return ms;
  };

  const handleTableStart = () => {
    updateCurrentTable((tbl) => {
      const prev = tbl.tableState;
      if (prev.status === "running") return tbl;
      const now = Date.now();

      // 從 idle 開局：新的一局，重設 lastClosedDurationMs
      if (prev.status === "idle") {
        const next: TableState = {
          status: "running",
          startTime: now,
          elapsedMs: 0,
          openedAt: new Date().toLocaleString(),
          closedAt: null,
          lastClosedDurationMs: 0,
        };
        return { ...tbl, tableState: next };
      }

      // 從暫停繼續
      const next: TableState = {
        ...prev,
        status: "running",
        startTime: now,
        closedAt: null,
      };
      return { ...tbl, tableState: next };
    });
  };

  const handleTablePause = () => {
    updateCurrentTable((tbl) => {
      const hasActivePlayer = tbl.seats.some((s) => s.status === "running");
      if (hasActivePlayer) {
        alert(
          lang === "zh"
            ? "仍有玩家在桌上，請先讓所有玩家休息或下桌，再暫停牌桌。"
            : "Some players are still seated. Please set all players to break or sit out before pausing the table."
        );
        return tbl;
      }

      const prev = tbl.tableState;
      if (prev.status !== "running" || !prev.startTime) return tbl;
      const now = Date.now();
      const newElapsed = prev.elapsedMs + (now - prev.startTime);
      const next: TableState = {
        ...prev,
        status: "paused",
        startTime: null,
        elapsedMs: newElapsed,
      };
      return { ...tbl, tableState: next };
    });
  };

  const handleTableStop = () => {
    updateCurrentTable((tbl) => {
      const hasActivePlayer = tbl.seats.some((s) => s.status === "running");
      if (hasActivePlayer) {
        alert(
          lang === "zh"
            ? "仍有玩家在桌上，請先讓所有玩家休息或下桌，再關桌。"
            : "Some players are still seated. Please set all players to break or sit out before closing the table."
        );
        return tbl;
      }

      const prev = tbl.tableState;
      if (prev.status === "idle") return tbl;
      let finalElapsed = prev.elapsedMs;
      if (prev.status === "running" && prev.startTime) {
        finalElapsed += Date.now() - prev.startTime;
      }

      alert(
        `${
          tbl.name
        } ${lang === "zh" ? "本局總運行時間：" : "Total table time this round: "}${formatTime(
          finalElapsed
        )}`
      );

      const next: TableState = {
        status: "idle",
        startTime: null,
        elapsedMs: 0,
        openedAt: prev.openedAt,
        closedAt: new Date().toLocaleString(),
        lastClosedDurationMs: finalElapsed,
      };
      return { ...tbl, tableState: next };
    });
  };

  // ------- 匯出 CSV（已改成：佔桌率 = 個人時數 / 所有玩家時數加總） -------

  const exportTableToCsv = (tbl: TableBundle) => {
    if (!tbl.sessions.length) {
      alert(
        lang === "zh"
          ? `${tbl.name} 目前沒有任何上桌紀錄可以匯出。`
          : `${tbl.name} has no session records to export.`
      );
      return;
    }

    const tState = tbl.tableState;
    let tableDurationMs = 0;

    if ((tState.lastClosedDurationMs ?? 0) > 0) {
      tableDurationMs = tState.lastClosedDurationMs;
    } else {
      tableDurationMs = getTableDisplayMs(tState);
    }

    const tableDurationSeconds = Math.floor(tableDurationMs / 1000);

    let openedAtText = tState.openedAt;
    let closedAtText = tState.closedAt;

    if (!openedAtText && tbl.sessions.length > 0) {
      openedAtText = tbl.sessions[tbl.sessions.length - 1].start;
    }
    if (!closedAtText && tbl.sessions.length > 0) {
      closedAtText = tbl.sessions[0].end;
    }

    // ★ 所有玩家本局上桌時間總和（佔桌率分母）
    const totalDurationMsAll = tbl.sessions.reduce(
      (sum, s) => sum + s.durationMs,
      0
    );

    const totalBuyInAll = tbl.sessions.reduce(
      (sum, s) => sum + (s.buyIn ?? 0),
      0
    );
    const uniqueMembers = new Set(
      tbl.sessions.map((s) => s.memberId)
    ).size;

    const tableInfoLines: (string | number)[][] = [
      [lang === "zh" ? "桌號" : "Table", tbl.name],
      [lang === "zh" ? "日期" : "Date", today],
      [
        lang === "zh" ? "開桌時間" : "Table Start Time",
        openedAtText ?? "",
      ],
      [
        lang === "zh" ? "關桌時間" : "Table End Time",
        closedAtText ?? "",
      ],
      [
        lang === "zh" ? "本局總秒數" : "Round Duration (sec)",
        tableDurationSeconds,
      ],
      [
        lang === "zh" ? "本局時間格式" : "Round Duration (HH:MM:SS)",
        formatTime(tableDurationMs),
      ],
      [
        lang === "zh" ? "所有玩家總買籌碼" : "Total Buy-in",
        totalBuyInAll,
      ],
      [
        lang === "zh"
          ? "總買入人數(不重複會員)"
          : "Unique Player Count",
        uniqueMembers,
      ],
      [],
    ];

    const header = [
      lang === "zh" ? "桌號" : "Table",
      lang === "zh" ? "日期" : "Date",
      "Seat",
      lang === "zh" ? "會員號碼" : "Member ID",
      lang === "zh" ? "開始時間" : "Start Time",
      lang === "zh" ? "結束時間" : "End Time",
      lang === "zh" ? "時長(秒)" : "Duration (sec)",
      lang === "zh" ? "時長(格式)" : "Duration (HH:MM:SS)",
      lang === "zh" ? "買籌碼" : "Buy-in",
      lang === "zh" ? "休息秒數" : "Break Seconds",
      lang === "zh"
        ? "本局佔所有玩家時數(%)"
        : "Share of All Players (%)",
    ];

    const rows = tbl.sessions.map((s) => {
      const durationSeconds = Math.floor(s.durationMs / 1000);
      const buyIn = s.buyIn ?? 0;
      const restSeconds = s.restMs ? Math.floor(s.restMs / 1000) : 0;

      // ★ 新公式：個人時數 / 所有玩家本局時數加總
      let ratioStr = "";
      if (totalDurationMsAll > 0) {
        const ratio = (s.durationMs / totalDurationMsAll) * 100;
        ratioStr = ratio.toFixed(2);
      }

      return [
        tbl.name,
        s.date,
        s.seatIndex + 1,
        s.memberId,
        s.start,
        s.end,
        durationSeconds,
        formatTime(s.durationMs),
        buyIn,
        restSeconds,
        ratioStr,
      ];
    });

    const allLines = [...tableInfoLines, header, ...rows];

    const csvLines = allLines.map((row) =>
      row
        .map((cell) => {
          const value = String(cell ?? "");
          if (value.includes(",") || value.includes('"')) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return value;
        })
        .join(",")
    );

    const csvContent = "\uFEFF" + csvLines.join("\n");
    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = tbl.name.replace(/\s+/g, "");
    const filename = `${safeName}_PokerSessions_${today}.csv`;
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ------- 單桌 Reset：先自動匯出，再清零 -------

  const handleTableReset = () => {
    const tbl = currentTable;

    const msgZh =
      "即將匯出本桌本局的 report，並清除本桌所有座位與紀錄，是否繼續？";
    const msgEn =
      "This will export the current table report and then reset all seats & records. Continue?";
    if (!window.confirm(lang === "zh" ? msgZh : msgEn)) {
      return;
    }

    if (tbl.sessions.length > 0) {
      exportTableToCsv(tbl);
    }

    updateCurrentTable((t) => ({
      ...t,
      tableState: {
        status: "idle",
        startTime: null,
        elapsedMs: 0,
        openedAt: null,
        closedAt: null,
        lastClosedDurationMs: 0,
      },
      seats: createEmptySeats(),
      sessions: [],
    }));
  };

  // ------- 座位工具 -------

  const getSeatDisplayMs = (seat: SeatState) => {
    let ms = seat.elapsedMs;
    if (seat.status === "running" && seat.startTime) {
      ms += Date.now() - seat.startTime;
    }
    return ms;
  };

  const getSeatTodayStats = (
    seat: SeatState,
    sessions: PlayerSessionRecord[]
  ) => {
    if (!seat.memberId) {
      return { totalMs: 0, count: 0 };
    }
    const seatSessions = sessions.filter(
      (s) =>
        s.date === today &&
        s.seatIndex === seat.seatIndex &&
        s.memberId === seat.memberId
    );
    const totalMs = seatSessions.reduce(
      (sum, s) => sum + s.durationMs,
      0
    );
    return { totalMs, count: seatSessions.length };
  };

  // ------- 單座位操作 -------

  const startSeatSession = (seatIndex: number) => {
    updateCurrentTable((tbl) => {
      if (tbl.tableState.status !== "running") {
        alert(
          lang === "zh"
            ? "請先運營開桌。"
            : "Please start the table before seating players."
        );
        return tbl;
      }

      const seat = tbl.seats.find((s) => s.seatIndex === seatIndex);
      if (!seat || !seat.memberId) return tbl;

      const now = Date.now();

      if (seat.status === "idle") {
        const input = window.prompt(
          `${tbl.name}\nSeat ${seatIndex + 1}\n${
            lang === "zh" ? "會員" : "Member"
          } ${seat.memberId}\n${
            lang === "zh"
              ? "請輸入本次買籌碼金額："
              : "Please enter buy-in amount:"
          }`,
          seat.lastBuyIn != null ? String(seat.lastBuyIn) : "0"
        );
        if (input === null) return tbl;
        const cleaned = input.replace(/,/g, "").trim();
        const parsed = Number(cleaned);
        if (Number.isNaN(parsed) || parsed < 0) {
          alert(
            lang === "zh"
              ? "買籌碼金額格式錯誤，請輸入數字。"
              : "Invalid buy-in amount. Please enter a number."
          );
          return tbl;
        }

        const newSeats = tbl.seats.map((s) =>
          s.seatIndex === seatIndex
            ? {
                ...s,
                status: "running" as TimerStatus,
                startTime: now,
                elapsedMs: 0,
                currentSessionStartText: new Date().toLocaleString(),
                currentSessionBuyIn: parsed,
                lastBuyIn: parsed,
                pausedSince: null,
                totalPausedMs: 0,
              }
            : s
        );
        return { ...tbl, seats: newSeats };
      }

      if (seat.status === "paused") {
        const pausedSince = seat.pausedSince ?? null;
        const extraRest =
          pausedSince != null ? Date.now() - pausedSince : 0;
        const newSeats = tbl.seats.map((s) =>
          s.seatIndex === seatIndex
            ? {
                ...s,
                status: "running" as TimerStatus,
                startTime: now,
                pausedSince: null,
                totalPausedMs: (s.totalPausedMs ?? 0) + extraRest,
              }
            : s
        );
        return { ...tbl, seats: newSeats };
      }

      return tbl;
    });
  };

  const pauseSeatSession = (seatIndex: number) => {
    updateCurrentTable((tbl) => {
      const seat = tbl.seats.find((s) => s.seatIndex === seatIndex);
      if (!seat || seat.status !== "running" || !seat.startTime) return tbl;

      const now = Date.now();
      const newElapsed = seat.elapsedMs + (now - seat.startTime);

      const newSeats = tbl.seats.map((s) =>
        s.seatIndex === seatIndex
          ? {
              ...s,
              status: "paused" as TimerStatus,
              startTime: null,
              elapsedMs: newElapsed,
              pausedSince: now,
            }
          : s
      );
      return { ...tbl, seats: newSeats };
    });
  };

  const topUpSeatBuyIn = (seatIndex: number) => {
    updateCurrentTable((tbl) => {
      const seat = tbl.seats.find((s) => s.seatIndex === seatIndex);
      if (!seat || !seat.memberId) return tbl;

      if (seat.status === "idle") {
        alert(
          lang === "zh"
            ? "尚未上桌，本輪買籌碼請在按「上桌」時輸入。"
            : "This seat has not started yet. Please set buy-in when seating the player."
        );
        return tbl;
      }

      const input = window.prompt(
        `${tbl.name}\nSeat ${seat.seatIndex + 1}\n${
          lang === "zh" ? "會員" : "Member"
        } ${seat.memberId}\n${
          lang === "zh"
            ? "請輸入加碼金額（正數）："
            : "Please enter top-up amount (positive):"
        }`,
        "0"
      );
      if (input === null) return tbl;

      const cleaned = input.replace(/,/g, "").trim();
      const add = Number(cleaned);
      if (Number.isNaN(add) || add <= 0) {
        alert(
          lang === "zh"
            ? "加碼金額需為大於 0 的數字。"
            : "Top-up amount must be a number greater than 0."
        );
        return tbl;
      }

      const current = seat.currentSessionBuyIn ?? 0;
      const newTotal = current + add;

      alert(
        `${tbl.name}\nSeat ${seat.seatIndex + 1}｜${
          lang === "zh" ? "會員" : "Member"
        } ${seat.memberId}\n${
          lang === "zh" ? "本輪累積買籌碼：" : "Total buy-in this session: "
        }${formatCurrency(newTotal)}`
      );

      const newSeats = tbl.seats.map((s) =>
        s.seatIndex === seatIndex
          ? {
              ...s,
              currentSessionBuyIn: newTotal,
              lastBuyIn: newTotal,
            }
          : s
      );
      return { ...tbl, seats: newSeats };
    });
  };

  const stopSeatSession = (seatIndex: number) => {
    updateCurrentTable((tbl) => {
      const seat = tbl.seats.find((s) => s.seatIndex === seatIndex);
      if (!seat || !seat.memberId) return tbl;
      if (seat.status === "idle") return tbl;

      let finalElapsed = seat.elapsedMs;
      if (seat.status === "running" && seat.startTime) {
        finalElapsed += Date.now() - seat.startTime;
      }

      let totalRestMs = seat.totalPausedMs ?? 0;
      if (seat.status === "paused" && seat.pausedSince != null) {
        totalRestMs += Date.now() - seat.pausedSince;
      }

      const endText = new Date().toLocaleString();
      const buyInValue =
        seat.currentSessionBuyIn ?? seat.lastBuyIn ?? 0;

      let newSessions = tbl.sessions;
      if (seat.currentSessionStartText) {
        const newSession: PlayerSessionRecord = {
          id: `${Date.now()}_${seatIndex}`,
          seatIndex,
          memberId: seat.memberId,
          date: today,
          start: seat.currentSessionStartText,
          end: endText,
          durationMs: finalElapsed,
          buyIn: buyInValue,
          restMs: totalRestMs,
        };
        newSessions = [newSession, ...tbl.sessions];
      }

      alert(
        `${tbl.name}\nSeat ${seatIndex + 1}｜${
          lang === "zh" ? "會員" : "Member"
        } ${seat.memberId}\n${
          lang === "zh" ? "本次上桌：" : "This session: "
        }${formatTime(finalElapsed)}\n${
          lang === "zh" ? "買籌碼：" : "Buy-in: "
        }${formatCurrency(buyInValue)}\n${
          lang === "zh" ? "休息秒數：" : "Break seconds: "
        }${Math.floor(totalRestMs / 1000)}`
      );

      const newSeats = tbl.seats.map((s) =>
        s.seatIndex === seatIndex
          ? {
              seatIndex: s.seatIndex,
              memberId: null,
              status: "idle" as TimerStatus,
              startTime: null,
              elapsedMs: 0,
              currentSessionStartText: null,
              currentSessionBuyIn: null,
              lastBuyIn: null,
              pausedSince: null,
              totalPausedMs: 0,
              batchSelected: false,
            }
          : s
      );

      return { ...tbl, seats: newSeats, sessions: newSessions };
    });
  };

  const forceClearSeat = (seatIndex: number) => {
    if (
      !window.confirm(
        `${currentTable.name} Seat ${
          seatIndex + 1
        }\n${
          lang === "zh"
            ? "確認直接清除此座位？（不產生紀錄）"
            : "Clear this seat without saving any record?"
        }`
      )
    ) {
      return;
    }
    updateCurrentTable((tbl) => {
      const newSeats = tbl.seats.map((s) =>
        s.seatIndex === seatIndex
          ? {
              seatIndex: s.seatIndex,
              memberId: null,
              status: "idle" as TimerStatus,
              startTime: null,
              elapsedMs: 0,
              currentSessionStartText: null,
              currentSessionBuyIn: null,
              lastBuyIn: null,
              pausedSince: null,
              totalPausedMs: 0,
              batchSelected: false,
            }
          : s
      );
      return { ...tbl, seats: newSeats };
    });
  };

  const moveSeatPlayer = (fromIndex: number) => {
    updateCurrentTable((tbl) => {
      const fromSeat = tbl.seats.find((s) => s.seatIndex === fromIndex);
      if (!fromSeat || !fromSeat.memberId) {
        alert(
          lang === "zh"
            ? "此座尚未登入玩家，無法換位。"
            : "No player on this seat. Cannot move."
        );
        return tbl;
      }

      const input = window.prompt(
        `${tbl.name}\nSeat ${fromIndex + 1}｜${
          lang === "zh" ? "會員" : "Member"
        } ${fromSeat.memberId}\n${
          lang === "zh"
            ? "請輸入要移動到的座位號碼 (1-9)："
            : "Enter target seat number (1-9):"
        }`,
        "1"
      );
      if (!input) return tbl;

      const targetSeatNo = Number(input);
      if (
        Number.isNaN(targetSeatNo) ||
        targetSeatNo < 1 ||
        targetSeatNo > 9
      ) {
        alert(
          lang === "zh"
            ? "座位號碼需為 1 到 9 的整數。"
            : "Seat number must be an integer between 1 and 9."
        );
        return tbl;
      }
      const toIndex = targetSeatNo - 1;
      if (toIndex === fromIndex) return tbl;

      const toSeat = tbl.seats.find((s) => s.seatIndex === toIndex);
      if (toSeat && toSeat.memberId) {
        alert(
          lang === "zh"
            ? "目標座位已有玩家，請先清除或選擇其他座位。"
            : "Target seat already has a player. Clear it or choose another seat."
        );
        return tbl;
      }

      const newSeats = tbl.seats.map((s) => {
        if (s.seatIndex === fromIndex) {
          return {
            seatIndex: fromIndex,
            memberId: null,
            status: "idle" as TimerStatus,
            startTime: null,
            elapsedMs: 0,
            currentSessionStartText: null,
            currentSessionBuyIn: null,
            lastBuyIn: null,
            pausedSince: null,
            totalPausedMs: 0,
            batchSelected: false,
          };
        } else if (s.seatIndex === toIndex && fromSeat) {
          return {
            ...fromSeat,
            seatIndex: toIndex,
          };
        }
        return s;
      });

      return { ...tbl, seats: newSeats };
    });
  };

  // ------- 批次上桌（只對有勾選的座位） -------

  const handleBatchStartSeats = () => {
    updateCurrentTable((tbl) => {
      if (tbl.tableState.status !== "running") {
        alert(
          lang === "zh"
            ? "請先運營開桌。"
            : "Please start the table before batch seating."
        );
        return tbl;
      }

      const seats = [...tbl.seats];
      let changed = false;

      for (let i = 0; i < seats.length; i++) {
        const seat = seats[i];

        if (!seat.batchSelected) continue; // 只處理有勾選的
        if (!seat.memberId) continue;
        if (seat.status !== "idle") continue;

        const input = window.prompt(
          `${tbl.name}\nSeat ${seat.seatIndex + 1}\n${
            lang === "zh" ? "會員" : "Member"
          } ${seat.memberId}\n${
            lang === "zh"
              ? "請輸入本次買籌碼金額（留空或取消略過此座位）："
              : "Enter buy-in amount for this seat (leave empty or cancel to skip):"
          }`,
          seat.lastBuyIn != null ? String(seat.lastBuyIn) : ""
        );

        if (input === null || input.trim() === "") {
          continue;
        }

        const cleaned = input.replace(/,/g, "").trim();
        const parsed = Number(cleaned);
        if (Number.isNaN(parsed) || parsed < 0) {
          alert(
            `${tbl.name} Seat ${
              seat.seatIndex + 1
            }\n${
              lang === "zh"
                ? "買籌碼格式錯誤，已略過此座位。"
                : "Invalid buy-in amount. This seat is skipped."
            }`
          );
          continue;
        }

        const now = Date.now();
        seats[i] = {
          ...seat,
          status: "running",
          startTime: now,
          elapsedMs: 0,
          currentSessionStartText: new Date().toLocaleString(),
          currentSessionBuyIn: parsed,
          lastBuyIn: parsed,
          pausedSince: null,
          totalPausedMs: 0,
        };
        changed = true;
      }

      if (!changed) {
        alert(
          lang === "zh"
            ? "沒有任何勾選且可上桌的座位，無法批次上桌。"
            : "No selected seats are available to batch sit in."
        );
        return tbl;
      }
      return { ...tbl, seats };
    });
  };

  // ------- 批次下桌（只對勾選且 running/paused 的座位） -------

  const handleBatchSitOut = () => {
    updateCurrentTable((tbl) => {
      const now = Date.now();
      let sessions = [...tbl.sessions];
      let changed = false;
      let affectedCount = 0;

      const seats = tbl.seats.map((seat) => {
        if (
          !seat.batchSelected ||
          !seat.memberId ||
          seat.status === "idle"
        ) {
          return seat;
        }

        if (!seat.currentSessionStartText) {
          return {
            ...seat,
            batchSelected: false,
          };
        }

        let finalElapsed = seat.elapsedMs;
        if (seat.status === "running" && seat.startTime) {
          finalElapsed += now - seat.startTime;
        }

        let totalRestMs = seat.totalPausedMs ?? 0;
        if (seat.status === "paused" && seat.pausedSince != null) {
          totalRestMs += now - seat.pausedSince;
        }

        const buyInValue =
          seat.currentSessionBuyIn ?? seat.lastBuyIn ?? 0;

        const newSession: PlayerSessionRecord = {
          id: `${now}_${seat.seatIndex}_${Math.random()
            .toString(36)
            .slice(2, 8)}`,
          seatIndex: seat.seatIndex,
          memberId: seat.memberId!,
          date: today,
          start: seat.currentSessionStartText!,
          end: new Date().toLocaleString(),
          durationMs: finalElapsed,
          buyIn: buyInValue,
          restMs: totalRestMs,
        };

        sessions = [newSession, ...sessions];
        changed = true;
        affectedCount += 1;

        return {
          seatIndex: seat.seatIndex,
          memberId: null,
          status: "idle" as TimerStatus,
          startTime: null,
          elapsedMs: 0,
          currentSessionStartText: null,
          currentSessionBuyIn: null,
          lastBuyIn: null,
          pausedSince: null,
          totalPausedMs: 0,
          batchSelected: false,
        };
      });

      if (!changed) {
        alert(
          lang === "zh"
            ? "沒有任何勾選且正在上桌/休息中的玩家，無法批次下桌。"
            : "No selected seats with active sessions to batch sit out."
        );
        return tbl;
      }

      alert(
        lang === "zh"
          ? `已批次下桌 ${affectedCount} 位玩家。`
          : `Batch sit-out completed for ${affectedCount} seat(s).`
      );

      return { ...tbl, seats, sessions };
    });
  };

  // ------- 會員登入數字鍵盤 -------

  const openMemberPad = (seatIndex: number) => {
    const currentSeat = currentTable.seats.find(
      (s) => s.seatIndex === seatIndex
    );
    setEditingSeatIndex(seatIndex);
    setMemberInput(currentSeat?.memberId ?? "");
  };

  const closeMemberPad = () => {
    setEditingSeatIndex(null);
    setMemberInput("");
  };

  const handleKeypadInput = (val: string) => {
    if (val === "back") {
      setMemberInput((prev) => prev.slice(0, -1));
    } else if (val === "clear") {
      setMemberInput("");
    } else {
      setMemberInput((prev) => (prev.length >= 12 ? prev : prev + val));
    }
  };

  const confirmMember = () => {
    if (editingSeatIndex === null) return;
    if (!memberInput.trim()) {
      alert(
        lang === "zh"
          ? "請輸入會員號碼。"
          : "Please enter a member ID."
      );
      return;
    }
    const trimmed = memberInput.trim();

    updateCurrentTable((tbl) => {
      const newSeats = tbl.seats.map((s) =>
        s.seatIndex === editingSeatIndex
          ? {
              ...s,
              memberId: trimmed,
              status: "idle" as TimerStatus,
              startTime: null,
              elapsedMs: 0,
              currentSessionStartText: null,
              currentSessionBuyIn: null,
              lastBuyIn: null,
              pausedSince: null,
              totalPausedMs: 0,
              batchSelected: false,
            }
          : s
      );
      return { ...tbl, seats: newSeats };
    });

    closeMemberPad();
  };

  const tableStatusText =
    currentTable.tableState.status === "idle"
      ? lang === "zh"
        ? "牌桌未開局"
        : "Table not started"
      : currentTable.tableState.status === "running"
      ? lang === "zh"
        ? "牌桌運行中…"
        : "Table running…"
      : lang === "zh"
      ? "牌桌暫停中"
      : "Table paused";

  // ------- UI -------

  const displayTableMs =
    (currentTable.tableState.lastClosedDurationMs ?? 0) > 0 &&
    currentTable.tableState.status === "idle"
      ? currentTable.tableState.lastClosedDurationMs
      : getTableDisplayMs(currentTable.tableState);

  return (
    <div
      style={{
        minHeight: "100vh",
        margin: 0,
        padding: "20px 10px",
        boxSizing: "border-box",
        display: "flex",
        justifyContent: "center",
        background:
          "radial-gradient(circle at top, #1f2937 0, #020617 55%, #000000 100%)",
        color: "#e5e7eb",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 1100,
          background:
            "linear-gradient(145deg, rgba(15,23,42,0.96), rgba(3,7,18,0.98))",
          borderRadius: 22,
          padding: "18px 16px 22px",
          boxShadow:
            "0 26px 60px rgba(0,0,0,0.8), 0 0 0 1px rgba(148,163,184,0.4)",
          border: "1px solid rgba(30,64,175,0.45)",
        }}
      >
        {/* 桌子 Tabs + 語言切換 */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 8,
            marginBottom: 12,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            {tables.map((tbl, idx) => {
              const isActive = idx === currentTableIndex;
              return (
                <button
                  key={tbl.id}
                  onClick={() => setCurrentTableIndex(idx)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: isActive
                      ? "1px solid rgba(59,130,246,0.9)"
                      : "1px solid rgba(75,85,99,0.9)",
                    background: isActive
                      ? "linear-gradient(to bottom right,#3b82f6,#1d4ed8)"
                      : "rgba(15,23,42,0.9)",
                    color: isActive ? "#eff6ff" : "#e5e7eb",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {tbl.name}
                  <span
                    style={{
                      fontSize: 10,
                      padding: "2px 6px",
                      borderRadius: 999,
                      background: "rgba(15,23,42,0.9)",
                      color: "#9ca3af",
                    }}
                  >
                    {tbl.sessions.length}{" "}
                    {lang === "zh" ? "筆" : "records"}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setLang(lang === "zh" ? "en" : "zh")}
            style={{
              padding: "6px 10px",
              borderRadius: 999,
              border: "1px solid rgba(148,163,184,0.7)",
              background: "rgba(15,23,42,0.98)",
              color: "#e5e7eb",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span style={{ fontSize: 12 }}>🌐</span>
            {lang === "zh" ? "EN" : "中文"}
          </button>
        </div>

        {/* 頂部區塊：標題 + 桌時計 + 批次按鈕 */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 18,
            marginBottom: 20,
            alignItems: "flex-start",
          }}
        >
          {/* 左側：品牌 + 說明 + 批次/Reset */}
          <div style={{ flex: "1 1 260px", minWidth: 260 }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "4px 10px",
                borderRadius: 999,
                background:
                  "linear-gradient(to right, rgba(16,185,129,0.22), rgba(59,130,246,0.22))",
                fontSize: 11,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "#a5f3fc",
                marginBottom: 8,
              }}
            >
              TABLE MANAGER
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: 22,
                fontWeight: 600,
                letterSpacing: "0.04em",
              }}
            >
              {lang === "zh" ? BRAND.zhName : BRAND.enName}｜
              {currentTable.name}
            </h1>
            <p
              style={{
                marginTop: 8,
                marginBottom: 0,
                fontSize: 13,
                color: "#9ca3af",
              }}
            >
              {lang === "zh" ? BRAND.zhSubTitle : BRAND.enSubTitle}
            </p>
            {currentTable.tableState.openedAt && (
              <p
                style={{
                  marginTop: 6,
                  marginBottom: 0,
                  fontSize: 12,
                  color: "#9ca3af",
                }}
              >
                {lang === "zh" ? "開桌時間：" : "Table start time: "}
                {currentTable.tableState.openedAt}
              </p>
            )}
            {currentTable.tableState.closedAt && (
              <p
                style={{
                  marginTop: 2,
                  marginBottom: 0,
                  fontSize: 12,
                  color: "#9ca3af",
                }}
              >
                {lang === "zh" ? "關桌時間：" : "Table end time: "}
                {currentTable.tableState.closedAt}
              </p>
            )}

            <div
              style={{
                marginTop: 10,
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <button
                onClick={() => exportTableToCsv(currentTable)}
                style={{
                  padding: "7px 12px",
                  borderRadius: 999,
                  border: "1px solid rgba(59,130,246,0.9)",
                  background:
                    "linear-gradient(to bottom right,#3b82f6,#2563eb)",
                  color: "#eff6ff",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {lang === "zh"
                  ? "匯出 Excel (CSV)"
                  : "Export Excel (CSV)"}
              </button>
              <button
                onClick={handleBatchStartSeats}
                style={{
                  padding: "7px 12px",
                  borderRadius: 999,
                  border: "1px solid rgba(16,185,129,0.9)",
                  background:
                    "linear-gradient(to bottom right,#22c55e,#16a34a)",
                  color: "#ecfdf5",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {lang === "zh"
                  ? "批次上桌＋買籌碼"
                  : "Batch Sit In + Buy-in"}
              </button>
              <button
                onClick={handleBatchSitOut}
                style={{
                  padding: "7px 12px",
                  borderRadius: 999,
                  border: "1px solid rgba(248,113,113,0.9)",
                  background:
                    "linear-gradient(to bottom right,#ef4444,#b91c1c)",
                  color: "#fef2f2",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {lang === "zh" ? "批次下桌" : "Batch Sit Out"}
              </button>
              <button
                onClick={handleTableReset}
                style={{
                  padding: "7px 12px",
                  borderRadius: 999,
                  border: "1px solid rgba(148,163,184,0.9)",
                  background:
                    "linear-gradient(to bottom right,#0f172a,#020617)",
                  color: "#e5e7eb",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {lang === "zh" ? "本桌 Reset" : "Reset Table"}
              </button>
            </div>

            <p
              style={{
                marginTop: 6,
                marginBottom: 0,
                fontSize: 11,
                color: "#9ca3af",
              }}
            >
              {lang === "zh"
                ? `${currentTable.name} 目前已記錄 ${
                    currentTable.sessions.length
                  } 筆上桌紀錄（需完成「下桌」才會計入，包含休息秒數與本局佔玩家總時數比例）`
                : `${currentTable.name} currently has ${
                    currentTable.sessions.length
                  } session records (saved only after "Sit Out", including break seconds & share of total player time in this round).`}
            </p>
          </div>

          {/* 右側：桌時計 */}
          <div
            style={{
              flex: "1 1 260px",
              minWidth: 260,
              display: "flex",
              justifyContent: "flex-end",
            }}
          >
            <div
              style={{
                width: "100%",
                maxWidth: 360,
                padding: 14,
                borderRadius: 18,
                background:
                  "radial-gradient(circle at top, rgba(148,163,184,0.18), rgba(15,23,42,0.9))",
                border: "1px solid rgba(148,163,184,0.5)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "#9ca3af",
                  }}
                >
                  TABLE CLOCK
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: "#c4b5fd",
                  }}
                >
                  {tableStatusText}
                </div>
              </div>
              <div
                style={{
                  fontFamily:
                    '"SF Mono", ui-monospace, Menlo, Monaco, Consolas, "Courier New", monospace',
                  fontWeight: 600,
                  textAlign: "center",
                  fontSize: 30,
                  letterSpacing: "0.14em",
                  color: "#f9fafb",
                  marginBottom: 10,
                }}
              >
                {formatTime(displayTableMs)}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  justifyContent: "center",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={handleTableStart}
                  disabled={currentTable.tableState.status === "running"}
                  style={{
                    padding: "7px 12px",
                    borderRadius: 999,
                    border: "1px solid rgba(34,197,94,0.7)",
                    background:
                      currentTable.tableState.status === "running"
                        ? "rgba(22,163,74,0.5)"
                        : "linear-gradient(to bottom right,#22c55e,#16a34a)",
                    color: "#ecfdf5",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor:
                      currentTable.tableState.status === "running"
                        ? "not-allowed"
                        : "pointer",
                    opacity:
                      currentTable.tableState.status === "running"
                        ? 0.6
                        : 1,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  ▶ {lang === "zh" ? "啟動" : "Start"}
                </button>
                <button
                  onClick={handleTablePause}
                  disabled={currentTable.tableState.status !== "running"}
                  style={{
                    padding: "7px 12px",
                    borderRadius: 999,
                    border: "1px solid rgba(234,179,8,0.75)",
                    background:
                      currentTable.tableState.status !== "running"
                        ? "rgba(234,179,8,0.3)"
                        : "linear-gradient(to bottom right,#facc15,#eab308)",
                    color: "#111827",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor:
                      currentTable.tableState.status !== "running"
                        ? "not-allowed"
                        : "pointer",
                    opacity:
                      currentTable.tableState.status !== "running"
                        ? 0.6
                        : 1,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  ⏸ {lang === "zh" ? "暫停" : "Pause"}
                </button>
                <button
                  onClick={handleTableStop}
                  disabled={currentTable.tableState.status === "idle"}
                  style={{
                    padding: "7px 12px",
                    borderRadius: 999,
                    border: "1px solid rgba(248,113,113,0.9)",
                    background:
                      currentTable.tableState.status === "idle"
                        ? "rgba(248,113,113,0.35)"
                        : "linear-gradient(to bottom right,#ef4444,#b91c1c)",
                    color: "#fef2f2",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor:
                      currentTable.tableState.status === "idle"
                        ? "not-allowed"
                        : "pointer",
                    opacity:
                      currentTable.tableState.status === "idle" ? 0.6 : 1,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  ■ {lang === "zh" ? "關桌" : "Close"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 座位區 */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 14,
          }}
        >
          {currentTable.seats.map((seat) => {
            const displayMs = getSeatDisplayMs(seat);
            const { totalMs, count } = getSeatTodayStats(
              seat,
              currentTable.sessions
            );
            const hasMember = !!seat.memberId;
            const seatLabel = `Seat ${seat.seatIndex + 1}`;

            let seatStatusText = "";
            if (!hasMember) {
              seatStatusText =
                lang === "zh" ? "空位" : "Empty seat";
            } else if (seat.status === "running") {
              seatStatusText =
                lang === "zh"
                  ? "上桌計時中"
                  : "Seated (running)";
            } else if (seat.status === "paused") {
              seatStatusText =
                lang === "zh" ? "休息中" : "On break";
            } else {
              seatStatusText =
                lang === "zh"
                  ? "等待上桌"
                  : "Waiting to start";
            }

            return (
              <div
                key={seat.seatIndex}
                style={{
                  borderRadius: 18,
                  padding: 12,
                  background: hasMember
                    ? "linear-gradient(145deg, rgba(15,23,42,0.95), rgba(3,7,18,0.98))"
                    : "linear-gradient(145deg, rgba(15,23,42,0.88), rgba(3,7,18,0.95))",
                  border: hasMember
                    ? "1px solid rgba(96,165,250,0.7)"
                    : "1px dashed rgba(75,85,99,0.8)",
                  boxShadow: hasMember
                    ? "0 16px 40px rgba(37,99,235,0.35)"
                    : "none",
                }}
              >
                {/* 座位標題 + 會員 + 買籌碼 */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 8,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        letterSpacing: "0.12em",
                        textTransform: "uppercase",
                        color: "#9ca3af",
                      }}
                    >
                      {seatLabel}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: hasMember ? "#e5e7eb" : "#6b7280",
                        marginTop: 3,
                      }}
                    >
                      {hasMember
                        ? lang === "zh"
                          ? `會員：${seat.memberId}`
                          : `Member: ${seat.memberId}`
                        : lang === "zh"
                        ? "尚未登入會員"
                        : "No member logged in"}
                    </div>
                    {hasMember && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "#fb923c",
                          marginTop: 2,
                        }}
                      >
                        {lang === "zh"
                          ? "最近買籌碼："
                          : "Last buy-in: "}
                        {formatCurrency(seat.lastBuyIn)}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => openMemberPad(seat.seatIndex)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 999,
                      border: "1px solid rgba(148,163,184,0.7)",
                      background: "rgba(15,23,42,0.9)",
                      color: "#e5e7eb",
                      fontSize: 11,
                      cursor: "pointer",
                    }}
                  >
                    {hasMember
                      ? lang === "zh"
                        ? "變更會員"
                        : "Change Member"
                      : lang === "zh"
                      ? "登入玩家"
                      : "Log In"}
                  </button>
                </div>

                {/* 當前計時 */}
                <div
                  style={{
                    marginBottom: 8,
                    padding: "6px 10px",
                    borderRadius: 12,
                    background:
                      "radial-gradient(circle at top, rgba(31,41,55,0.9), rgba(15,23,42,0.98))",
                    border: "1px solid rgba(55,65,81,0.9)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      color: "#9ca3af",
                      marginBottom: 2,
                    }}
                  >
                    {lang === "zh"
                      ? "當前上桌時間"
                      : "Current session time"}
                  </div>
                  <div
                    style={{
                      fontFamily:
                        '"SF Mono", ui-monospace, Menlo, Monaco, Consolas, "Courier New", monospace',
                      fontSize: 22,
                      letterSpacing: "0.12em",
                    }}
                  >
                    {formatTime(displayMs)}
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      fontSize: 11,
                      color: "#9ca3af",
                    }}
                  >
                    {lang === "zh" ? "狀態：" : "Status: "}
                    {seatStatusText}
                  </div>
                </div>

                {/* 今日統計 */}
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    marginBottom: 8,
                    fontSize: 12,
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      padding: 8,
                      borderRadius: 10,
                      background: "rgba(21,128,61,0.18)",
                      border: "1px solid rgba(34,197,94,0.38)",
                      color: "#bbf7d0",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        marginBottom: 2,
                      }}
                    >
                      {lang === "zh"
                        ? "今日總上桌"
                        : "Total time today"}
                    </div>
                    <div
                      style={{
                        fontFamily:
                          '"SF Mono", ui-monospace, Menlo, Monaco, Consolas, "Courier New", monospace',
                        fontSize: 15,
                      }}
                    >
                      {formatTime(totalMs)}
                    </div>
                  </div>
                  <div
                    style={{
                      flex: 1,
                      padding: 8,
                      borderRadius: 10,
                      background: "rgba(37,99,235,0.18)",
                      border: "1px solid rgba(59,130,246,0.5)",
                      color: "#dbeafe",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        marginBottom: 2,
                      }}
                    >
                      {lang === "zh"
                        ? "今日上桌次數"
                        : "Sessions today"}
                    </div>
                    <div style={{ fontSize: 15 }}>
                      {count} {lang === "zh" ? "次" : ""}
                    </div>
                  </div>
                </div>

                {/* 上桌 / 休息 / 下桌 / 加買籌碼 */}
                <div
                  style={{
                    display: "flex",
                    gap: 6,
                    flexWrap: "wrap",
                    marginBottom: 6,
                  }}
                >
                  <button
                    onClick={() => startSeatSession(seat.seatIndex)}
                    disabled={!hasMember || seat.status === "running"}
                    style={{
                      flex: 1,
                      minWidth: 70,
                      padding: "7px 8px",
                      borderRadius: 999,
                      border: "1px solid rgba(34,197,94,0.7)",
                      background:
                        !hasMember || seat.status === "running"
                          ? "rgba(22,163,74,0.5)"
                          : "linear-gradient(to bottom right,#22c55e,#16a34a)",
                      color: "#ecfdf5",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor:
                        !hasMember || seat.status === "running"
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        !hasMember || seat.status === "running" ? 0.6 : 1,
                    }}
                  >
                    {lang === "zh" ? "上桌" : "Sit In"}
                  </button>
                  <button
                    onClick={() => pauseSeatSession(seat.seatIndex)}
                    disabled={!hasMember || seat.status !== "running"}
                    style={{
                      flex: 1,
                      minWidth: 70,
                      padding: "7px 8px",
                      borderRadius: 999,
                      border: "1px solid rgba(234,179,8,0.75)",
                      background:
                        !hasMember || seat.status !== "running"
                          ? "rgba(234,179,8,0.3)"
                          : "linear-gradient(to bottom right,#facc15,#eab308)",
                      color: "#111827",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor:
                        !hasMember || seat.status !== "running"
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        !hasMember || seat.status !== "running" ? 0.6 : 1,
                    }}
                  >
                    {lang === "zh" ? "休息" : "Break"}
                  </button>
                  <button
                    onClick={() => stopSeatSession(seat.seatIndex)}
                    disabled={!hasMember || seat.status === "idle"}
                    style={{
                      flex: 1,
                      minWidth: 70,
                      padding: "7px 8px",
                      borderRadius: 999,
                      border: "1px solid rgba(248,113,113,0.9)",
                      background:
                        !hasMember || seat.status === "idle"
                          ? "rgba(248,113,113,0.35)"
                          : "linear-gradient(to bottom right,#ef4444,#b91c1c)",
                      color: "#fef2f2",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor:
                        !hasMember || seat.status === "idle"
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        !hasMember || seat.status === "idle" ? 0.6 : 1,
                    }}
                  >
                    {lang === "zh" ? "下桌" : "Sit Out"}
                  </button>
                  <button
                    onClick={() => topUpSeatBuyIn(seat.seatIndex)}
                    disabled={!hasMember || seat.status === "idle"}
                    style={{
                      flexBasis: "100%",
                      padding: "6px 8px",
                      borderRadius: 999,
                      border: "1px solid rgba(249,115,22,0.9)",
                      background:
                        !hasMember || seat.status === "idle"
                          ? "rgba(249,115,22,0.25)"
                          : "linear-gradient(to bottom right,#fb923c,#ea580c)",
                      color: "#fffbeb",
                      fontSize: 11,
                      fontWeight: 600,
                      cursor:
                        !hasMember || seat.status === "idle"
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        !hasMember || seat.status === "idle" ? 0.6 : 1,
                      marginTop: 2,
                    }}
                  >
                    {lang === "zh" ? "加買籌碼" : "Add Chips"}
                  </button>
                </div>

                {/* 批次選取 + 換位 / 清除 */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 4,
                  }}
                >
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 11,
                      color: hasMember ? "#9ca3af" : "#4b5563",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={!!seat.batchSelected}
                      disabled={!hasMember}
                      onChange={() =>
                        updateCurrentTable((tbl) => {
                          const newSeats = tbl.seats.map((s) =>
                            s.seatIndex === seat.seatIndex
                              ? {
                                  ...s,
                                  batchSelected: !s.batchSelected,
                                }
                              : s
                          );
                          return { ...tbl, seats: newSeats };
                        })
                      }
                      style={{ cursor: hasMember ? "pointer" : "not-allowed" }}
                    />
                    {lang === "zh" ? "批次選取" : "Batch select"}
                  </label>
                  <div
                    style={{
                      display: "flex",
                      gap: 6,
                    }}
                  >
                    <button
                      onClick={() => moveSeatPlayer(seat.seatIndex)}
                      disabled={!hasMember}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 999,
                        border: "1px solid rgba(56,189,248,0.8)",
                        background: "rgba(15,23,42,0.9)",
                        color: "#7dd3fc",
                        fontSize: 11,
                        cursor: !hasMember ? "not-allowed" : "pointer",
                        opacity: !hasMember ? 0.5 : 1,
                      }}
                    >
                      {lang === "zh" ? "換位" : "Move Seat"}
                    </button>
                    <button
                      onClick={() => forceClearSeat(seat.seatIndex)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 999,
                        border: "1px solid rgba(148,163,184,0.7)",
                        background: "rgba(15,23,42,0.9)",
                        color: "#e5e7eb",
                        fontSize: 11,
                        cursor: "pointer",
                      }}
                    >
                      {lang === "zh" ? "清除座位" : "Clear Seat"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 數字鍵盤：會員登入 */}
        {editingSeatIndex !== null && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(15,23,42,0.85)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 50,
            }}
          >
            <div
              style={{
                width: "100%",
                maxWidth: 320,
                background:
                  "linear-gradient(145deg, rgba(15,23,42,0.98), rgba(3,7,18,1))",
                borderRadius: 18,
                padding: 16,
                border: "1px solid rgba(148,163,184,0.8)",
                boxShadow: "0 24px 60px rgba(0,0,0,0.9)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                  }}
                >
                  {currentTable.name} Seat {editingSeatIndex + 1}｜
                  {lang === "zh" ? "輸入會員號碼" : "Enter Member ID"}
                </div>
                <button
                  onClick={closeMemberPad}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#9ca3af",
                    fontSize: 18,
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>

              <div
                style={{
                  marginBottom: 10,
                  padding: "8px 10px",
                  borderRadius: 10,
                  background: "rgba(15,23,42,0.95)",
                  border: "1px solid rgba(55,65,81,0.9)",
                  fontFamily:
                    '"SF Mono", ui-monospace, Menlo, Monaco, Consolas, "Courier New", monospace',
                  fontSize: 18,
                  textAlign: "right",
                  color: "#f9fafb",
                }}
              >
                {memberInput ||
                  (lang === "zh" ? "請輸入…" : "Enter...")}
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: 8,
                  marginBottom: 10,
                }}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <button
                    key={n}
                    onClick={() => handleKeypadInput(String(n))}
                    style={{
                      padding: "10px 0",
                      borderRadius: 12,
                      border: "1px solid rgba(75,85,99,0.9)",
                      background: "rgba(15,23,42,0.98)",
                      color: "#e5e7eb",
                      fontSize: 16,
                      cursor: "pointer",
                    }}
                  >
                    {n}
                  </button>
                ))}
                <button
                  onClick={() => handleKeypadInput("clear")}
                  style={{
                    padding: "10px 0",
                    borderRadius: 12,
                    border: "1px solid rgba(75,85,99,0.9)",
                    background: "rgba(15,23,42,0.98)",
                    color: "#e5e7eb",
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  {lang === "zh" ? "清除" : "Clear"}
                </button>
                <button
                  onClick={() => handleKeypadInput("0")}
                  style={{
                    padding: "10px 0",
                    borderRadius: 12,
                    border: "1px solid rgba(75,85,99,0.9)",
                    background: "rgba(15,23,42,0.98)",
                    color: "#e5e7eb",
                    fontSize: 16,
                    cursor: "pointer",
                  }}
                >
                  0
                </button>
                <button
                  onClick={() => handleKeypadInput("back")}
                  style={{
                    padding: "10px 0",
                    borderRadius: 12,
                    border: "1px solid rgba(75,85,99,0.9)",
                    background: "rgba(15,23,42,0.98)",
                    color: "#e5e7eb",
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  ←
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                }}
              >
                <button
                  onClick={closeMemberPad}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: "1px solid rgba(75,85,99,0.9)",
                    background: "rgba(15,23,42,0.98)",
                    color: "#e5e7eb",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {lang === "zh" ? "取消" : "Cancel"}
                </button>
                <button
                  onClick={confirmMember}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: "1px solid rgba(59,130,246,0.9)",
                    background:
                      "linear-gradient(to bottom right,#3b82f6,#2563eb)",
                    color: "#eff6ff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {lang === "zh" ? "確認登入" : "Confirm"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TimerPage;
