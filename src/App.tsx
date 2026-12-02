/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameModal } from './components/GameModal';
import { HudOverlay } from './components/HudOverlay';
import { IslandEngine } from './game/IslandEngine';
import { GameStore } from './game/store';
import type { HudSnapshot, ModalView } from './game/types';

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [engine, setEngine] = useState<IslandEngine | null>(null);

  const store = useMemo(() => new GameStore(), []);
  const [modal, setModal] = useState<ModalView>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [, setStoreTick] = useState(0);

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    save: store.state,
    hp: store.getMaxHp(),
    maxHp: store.getMaxHp(),
    resource: store.getResourceKind() === 'mana' ? store.getMaxResource() : 0,
    maxResource: store.getMaxResource(),
    resourceKind: store.getResourceKind(),
    ultCharge: 0,
    dead: false,
    hurtOpacity: 0,
    indoors: false,
    region: 'beach',
    hint: 'اضغط على الأرض لتمشي، أو تحدث مع الشيخ أدريك لبدء أول مهمة',
    fastMode: false,
    skillCooldowns: {},
    warcryBuffMs: 0,
    shieldMs: 0,
    stealthMs: 0,
    summonCount: 0,
    crouching: false,
    autoMode: false,
    interactPrompt: null,
    readyTurnInCount: 0,
    availableQuestCount: store.getQuestSummaryCounts().availableQuestCount,
  }));

  useEffect(() => {
    const lang = store.state.settings?.language || 'ar';
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    const unsub = store.subscribe(() => {
      setStoreTick((t) => t + 1);
      setHud((prev) => ({
        ...prev,
        save: { ...store.state },
        maxHp: store.getMaxHp(),
        maxResource: store.getMaxResource(),
        resourceKind: store.getResourceKind(),
        readyTurnInCount: store.getQuestSummaryCounts().readyTurnInCount,
        availableQuestCount: store.getQuestSummaryCounts().availableQuestCount,
      }));
    });
    return () => {
      unsub();
    };
  }, [store]);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const instance = new IslandEngine(container, store, {
      onModalChange: (nextModal) => setModal(nextModal),
      onHudUpdate: (snap) => setHud(snap),
      onWebGLError: (msg) => setWebglError(msg),
    });
    setEngine(instance);

    return () => {
      instance.dispose();
      setEngine(null);
    };
  }, [store]);

  const handleOpenModal = useCallback(
    (nextModal: ModalView) => {
      engine?.setModalState(nextModal);
      setModal(nextModal);
    },
    [engine]
  );

  const handleCloseModal = useCallback(() => {
    engine?.closeModal();
    setModal(null);
  }, [engine]);

  return (
    <main
      dir="rtl"
      className="relative h-screen w-screen overflow-hidden bg-[#1d6f93] select-none touch-none"
    >
      {/* 3D WebGL Stage */}
      <div
        ref={stageRef}
        className="absolute inset-0 h-full w-full"
      />

      {/* Graceful WebGL fallback */}
      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0d1720]/90 p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-[#e8b04a]/40 bg-[#13202a] p-5 shadow-xl">
            <h1 className="text-lg font-bold text-[#ffd45e]">Avallon World</h1>
            <p className="mt-2 text-sm text-white/85">{webglError}</p>
          </div>
        </div>
      )}

      {/* Semantic HUD Overlay */}
      <HudOverlay
        hud={hud}
        engine={engine}
        store={store}
        onOpenModal={handleOpenModal}
      />

      {/* Interactive Modal Sheets */}
      <GameModal
        modal={modal}
        hud={hud}
        store={store}
        engine={engine}
        onClose={handleCloseModal}
        onOpenModal={handleOpenModal}
      />
    </main>
  );
}
