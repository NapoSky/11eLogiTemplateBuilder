import { regionalIndicator, renderDiscordPreviewHtml } from '../services/discordPreview';
import { FORGE_EMOJIS } from '../services/discordEmojis';

test('shares MPF A–Z point markers without changing their existing fallback', () => {
  expect(regionalIndicator(0)).toBe('🇦'); expect(regionalIndicator(25)).toBe('🇿');
  expect(regionalIndicator(26)).toBe('•'); expect(regionalIndicator(-1)).toBe('•');
});

test.each(FORGE_EMOJIS)('renders Forge $name from its shortcode and full Discord code using a local image', emoji => {
  const container = document.createElement('div');
  const token = `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`;
  container.innerHTML = renderDiscordPreviewHtml(`**:${emoji.name}:** ${token}`);
  const images = container.querySelectorAll('img');
  expect(images).toHaveLength(2);
  expect(container.querySelector('strong img')).toBeTruthy();
  for (const image of images) expect(image.getAttribute('src')).toBe(`/${emoji.asset}`);
  expect(images[0].alt).toBe(`:${emoji.name}:`);
  expect(images[1].alt).toBe(token);
});

test('uses the Forge x alias, preserves legacy alarm IDs and leaves unknown tokens and HTML inert', () => {
  const container = document.createElement('div');
  container.innerHTML = renderDiscordPreviewHtml(':x: :RX: <a:bell:1308239734618984508> <:alarm:999> :unknown: <script>alert(1)</script>');
  expect(container.querySelectorAll('img')).toHaveLength(3);
  expect(container.querySelectorAll('img')[0].getAttribute('src')).toBe('/assets/emojis/forge/rx.png');
  expect(container.querySelectorAll('img')[1].getAttribute('src')).toBe('/assets/emojis/forge/rx.png');
  expect(container.querySelectorAll('img')[2].getAttribute('src')).toBe('/assets/emojis/alarm_icon.gif');
  expect(container.textContent).toContain('<:alarm:999> :unknown: <script>alert(1)</script>');
  expect(container.querySelector('script')).toBeNull();
});

test('renders title, section and emoji formatting while keeping injected HTML inert', () => {
  const container = document.createElement('div');
  container.innerHTML = renderDiscordPreviewHtml('__**Task force**__\n__Stage 1__\n🇦・Produce <img src=x onerror=alert(1)>\n:checkmark: **Done**');
  expect(container.querySelector('u strong')!.textContent).toBe('Task force');
  expect(container.querySelector('img')).toBeNull();
  expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  expect(container.textContent).toContain('✅ Done');
});
