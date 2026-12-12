import { attachModalMovement } from '../services/modalMovement';

function pointer(target: HTMLElement, type: string, clientX: number, clientY: number, pointerId = 1, button = 0): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  target.dispatchEvent(event);
  return event;
}

describe('modal movement', () => {
  let panel: HTMLDivElement;
  let handle: HTMLButtonElement;
  let movement: ReturnType<typeof attachModalMovement>;
  let panelWidth: number;
  let panelHeight: number;

  beforeEach(() => {
    jest.replaceProperty(window, 'innerWidth', 1440);
    jest.replaceProperty(window, 'innerHeight', 900);
    panelWidth = 896;
    panelHeight = 600;
    panel = document.createElement('div');
    panel.innerHTML = '<button data-modal-move><svg></svg></button><textarea readonly>Copy this text</textarea>';
    document.body.appendChild(panel);
    handle = panel.querySelector('button')!;
    let captured: number | null = null;
    handle.setPointerCapture = jest.fn(id => { captured = id; });
    handle.hasPointerCapture = jest.fn(id => captured === id);
    handle.releasePointerCapture = jest.fn(() => { captured = null; });
    jest.spyOn(panel, 'getBoundingClientRect').mockImplementation(() => {
      const [x, y] = panel.style.transform.match(/-?[\d.]+/g)?.map(Number) ?? [0, 0];
      const width = Math.min(panelWidth, window.innerWidth - 32);
      return new DOMRect((window.innerWidth - width) / 2 + x, (window.innerHeight - panelHeight) / 2 + y, width, panelHeight);
    });
    movement = attachModalMovement(panel);
    movement.refresh();
  });

  afterEach(() => {
    movement.destroy();
    panel.remove();
    jest.restoreAllMocks();
  });

  test('only the dedicated handle moves the panel; text selection and its arrow keys stay available', () => {
    const textarea = panel.querySelector('textarea')!;
    expect(pointer(textarea, 'pointerdown', 300, 200).defaultPrevented).toBe(false);
    pointer(textarea, 'pointermove', 500, 300);
    pointer(textarea, 'pointerup', 500, 300);
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
    textarea.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(panel.style.transform).toBe('translate(0px, 0px)');

    expect(pointer(handle, 'pointerdown', 1100, 180).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(handle);
    pointer(handle, 'pointermove', 1200, 230);
    pointer(handle, 'pointerup', 1200, 230);
    handle.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(panel.style.transform).toBe('translate(100px, 50px)');
    expect(handle.setPointerCapture).toHaveBeenCalledWith(1);
    expect(handle.releasePointerCapture).toHaveBeenCalledWith(1);
  });

  test('keeps every edge inside the viewport with a 16px margin', () => {
    pointer(handle, 'pointerdown', 1100, 180);
    pointer(handle, 'pointermove', 10000, 10000);
    let rect = panel.getBoundingClientRect();
    expect(rect.right).toBe(window.innerWidth - 16);
    expect(rect.bottom).toBe(window.innerHeight - 16);
    pointer(handle, 'pointermove', -10000, -10000);
    rect = panel.getBoundingClientRect();
    expect(rect.left).toBe(16);
    expect(rect.top).toBe(16);
  });

  test('a title bar drags from its title or empty space and leaves nested buttons independent', () => {
    movement.destroy();
    panel.innerHTML = '<header data-modal-move tabindex="0"><h2>PNG preview</h2><button>Expand</button><button>Close</button></header>';
    const bar = panel.querySelector<HTMLElement>('header')!;
    const title = panel.querySelector<HTMLElement>('h2')!;
    const expand = panel.querySelector<HTMLButtonElement>('button')!;
    const action = jest.fn();
    expand.addEventListener('click', action);
    movement = attachModalMovement(panel);
    movement.refresh();
    expect(pointer(title, 'pointerdown', 300, 200).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(bar);
    pointer(bar, 'pointermove', 380, 240);
    pointer(bar, 'pointerup', 380, 240);
    bar.click();
    expect(panel.style.transform).toBe('translate(80px, 40px)');

    expect(pointer(expand, 'pointerdown', 400, 200).defaultPrevented).toBe(false);
    pointer(expand, 'pointermove', 500, 300);
    pointer(expand, 'pointerup', 500, 300);
    expand.click();
    expect(action).toHaveBeenCalledTimes(1);
    expect(panel.style.transform).toBe('translate(80px, 40px)');
    const arrow = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
    expand.dispatchEvent(arrow);
    expect(arrow.defaultPrevented).toBe(false);
    expect(panel.style.transform).toBe('translate(80px, 40px)');
  });

  test('ignores secondary buttons and other pointers, and stops on cancellation or lost capture', () => {
    pointer(handle, 'pointerdown', 100, 100, 1, 2);
    pointer(handle, 'pointermove', 200, 200);
    expect(panel.style.transform).toBe('translate(0px, 0px)');
    pointer(handle, 'pointerdown', 100, 100);
    pointer(handle, 'pointermove', 200, 200, 2);
    expect(panel.style.transform).toBe('translate(0px, 0px)');
    pointer(handle, 'pointermove', 150, 150);
    pointer(handle, 'pointercancel', 150, 150);
    pointer(handle, 'pointermove', 200, 200);
    expect(panel.style.transform).toBe('translate(50px, 50px)');
    pointer(handle, 'pointerdown', 150, 150);
    pointer(handle, 'lostpointercapture', 150, 150);
    pointer(handle, 'pointermove', 200, 200);
    expect(panel.style.transform).toBe('translate(50px, 50px)');
  });

  test('supports arrow keys, larger Shift steps, and Home/click to center', () => {
    const key = (key: string, shiftKey = false): void => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));
    };
    key('ArrowRight');
    key('ArrowDown', true);
    expect(panel.style.transform).toBe('translate(10px, 40px)');
    key('ArrowLeft', true);
    key('ArrowUp');
    expect(panel.style.transform).toBe('translate(-30px, 30px)');
    key('Home');
    expect(panel.style.transform).toBe('translate(0px, 0px)');
    key('ArrowRight');
    handle.click();
    expect(panel.style.transform).toBe('translate(0px, 0px)');
  });

  test('reclamps after resizing the viewport or changing content dimensions', () => {
    pointer(handle, 'pointerdown', 1100, 180);
    pointer(handle, 'pointermove', 1300, 280);
    pointer(handle, 'pointerup', 1300, 280);
    jest.replaceProperty(window, 'innerWidth', 1000);
    jest.replaceProperty(window, 'innerHeight', 800);
    window.dispatchEvent(new Event('resize'));
    expect(panel.getBoundingClientRect().right).toBe(984);
    expect(panel.getBoundingClientRect().bottom).toBe(784);
    panelWidth = 950;
    panelHeight = 750;
    movement.refresh();
    expect(panel.getBoundingClientRect().right).toBe(984);
    expect(panel.getBoundingClientRect().bottom).toBe(784);
  });

  test('recenters and disables movement on small viewports or when the panel cannot fit', () => {
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    jest.replaceProperty(window, 'innerWidth', 390);
    window.dispatchEvent(new Event('resize'));
    expect(handle.disabled).toBe(true);
    expect(panel.style.transform).toBe('translate(0px, 0px)');
    pointer(handle, 'pointerdown', 100, 100);
    pointer(handle, 'pointermove', 150, 150);
    expect(panel.style.transform).toBe('translate(0px, 0px)');
    jest.replaceProperty(window, 'innerWidth', 1440);
    panelHeight = 880;
    movement.refresh();
    expect(handle.disabled).toBe(true);
    panelHeight = 600;
    movement.refresh();
    expect(handle.disabled).toBe(false);
  });

  test('preserves a window corner across content resizing and clamps a restored window to the viewport', () => {
    const before = panel.getBoundingClientRect();
    panelWidth = 240; panelHeight = 56;
    movement.placeAt(before.left, before.top);
    expect(panel.getBoundingClientRect().left).toBe(before.left);
    expect(panel.getBoundingClientRect().top).toBe(before.top);
    movement.placeAt(1300, 800);
    panelWidth = 896; panelHeight = 600;
    const collapsed = panel.getBoundingClientRect();
    movement.placeAt(collapsed.left, collapsed.top);
    expect(panel.getBoundingClientRect().right).toBe(window.innerWidth - 16);
    expect(panel.getBoundingClientRect().bottom).toBe(window.innerHeight - 16);
  });

  test('removes listeners and releases capture when destroyed', () => {
    pointer(handle, 'pointerdown', 100, 100);
    movement.destroy();
    expect(handle.releasePointerCapture).toHaveBeenCalledWith(1);
    const rect = jest.mocked(panel.getBoundingClientRect);
    rect.mockClear();
    window.dispatchEvent(new Event('resize'));
    pointer(handle, 'pointermove', 200, 200);
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(rect).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('translate(0px, 0px)');
  });
});
