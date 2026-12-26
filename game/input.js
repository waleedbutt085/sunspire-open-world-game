// Unified keyboard and mouse controls for on-foot travel, skiff sailing, map, and pause.

import { screenToWorld } from './camera.js';

export function createInputController(canvas, callbacks) {
  const keys = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    pointerTarget: null,
    pointerDown: false,
  };

  function recomputeAxes() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    state.moveX = x;
    state.moveY = y;
    if (x !== 0 || y !== 0) state.pointerTarget = null;
  }

  function onKeyDown(e) {
    callbacks.onFirstGesture?.();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    const fresh = !keys.has(e.code);
    keys.add(e.code);
    recomputeAxes();
    if (!fresh) return;

    if (e.code === 'KeyE') callbacks.onInteract?.();
    else if (e.code === 'Space') callbacks.onBoost?.();
    else if (e.code === 'KeyM') callbacks.onToggleMap?.();
    else if (e.code === 'KeyP' || e.code === 'Escape') callbacks.onTogglePause?.();
    else if (e.code === 'KeyV') callbacks.onToggleMute?.();
    else if (e.code === 'Enter') callbacks.onConfirm?.();
  }

  function onKeyUp(e) {
    keys.delete(e.code);
    recomputeAxes();
  }

  function onBlur() {
    keys.clear();
    state.moveX = 0;
    state.moveY = 0;
    state.pointerDown = false;
    state.pointerTarget = null;
  }

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return screenToWorld(callbacks.getCamera(), sx, sy, rect.width, rect.height);
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    callbacks.onFirstGesture?.();
    const pt = toWorld(e);
    if (callbacks.onWorldClick?.(pt)) {
      state.pointerTarget = null;
      return;
    }
    state.pointerDown = true;
    state.pointerTarget = pt;
  }

  function onPointerMove(e) {
    if (!state.pointerDown) return;
    state.pointerTarget = toWorld(e);
  }

  function onPointerUp() {
    state.pointerDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  return {
    state,
    clear() {
      keys.clear();
      recomputeAxes();
      state.pointerTarget = null;
      state.pointerDown = false;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    },
  };
}
