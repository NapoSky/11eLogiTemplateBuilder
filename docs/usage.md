# User guide

[Back to README](../README.md) · [Calculation rules](calculations.md)

The app has five tabs. Start with the one matching your task; each workspace keeps its own saved work.
Button names below match the English interface. The **?** help panel also offers French explanations.

## Template: create a stockpile checklist

1. Double-click the work area, or click **New Section**, to add a section.
2. Search or browse items in the sidebar. Use **All / Warden / Colonial** to filter by faction.
3. Drag an icon into a section. Drag placed icons to reorder them.
4. Click an icon to edit its quantity or subtype, such as a crate marker.
5. Drag a section header to move it, or a corner to resize it. Use **Size** (S through XXL) and **Background** to adjust the appearance.
6. Click **PNG** for a 1920 × 1080 image, or **Export JSON** for an editable file. **Load** reopens a JSON template.

**PNG preview** opens a floating window that updates as you edit, without resizing the template. Use the expand button for a larger view, or drag the **PNG preview** title bar to move it within the screen. Focus the title bar and press **Home** to center it. Use the collapse button to park a small blue **PNG preview** bar at the bottom right of the screen. Click that bar to restore the previous window size and position. The editor remains usable behind the preview; close the window with its cross or **Escape** while it is focused. Clicking **PNG preview** in the editor toolbar always opens it at its initial centered position and normal size.

Each grid cell holds one asset. Dropping a sidebar asset onto an occupied cell replaces its contents with the new asset's default quantity and no subtype. Moving an existing asset within the same section exchanges occupied cells; moving it between sections replaces the destination asset and retains the incoming quantity and subtype. Loading an older template with overlapping assets moves each duplicate to the next free cell, without changing its quantity or subtype. Existing distinct positions stay in place.

For Stockpile comparisons, ordinary depot item targets represent crates. Vehicle and structure targets represent units unless you select the **Crate** subtype. See [stockpile units](calculations.md#stockpile-units) for examples and older-file behavior.

## Production: regiment list or personal run

Open **Production**, then choose **MPF Todolist** or **Logi Calculator**.
Their items, quantities and faction choices are independent; editing one does not update the other.

### MPF Todolist

Use this workspace to prepare the regiment's orders for the Mass Production Factory (MPF).

1. Set the list title and faction. Enable **Auto-date** to add today's date to the title.
2. Drag or double-click sidebar items to add orders, then set each line's **× order count**.
3. Use **Text** to insert instructions or other free text. Discord Markdown is supported.
4. Check **Discord Preview**, then click **Copy** or download **.txt**.

The emoji picker in each text block includes 11eForge's **Alarm**, **Todolist**, animated **Orange diamond**, **Green circle**, **Red square**, and **Cross**, alongside the existing symbols. The preview shows the local images and animations; copied text keeps shortcodes such as `:alarm:` for 11eForge to resolve when publishing. Existing full Discord emoji codes remain supported. These application emojis are intended for publication through 11eForge.

**Load** imports a todolist export (`.txt`) or text copied directly from a Discord embed, including copies flattened onto one line. Known category headings and regional letter markers identify tasks; other text becomes text blocks under the preceding category (or at the top before any category). Notes keep their links, emojis and Markdown. Crossed-out embed tasks become active orders again; crossed-out notes stay crossed out. Unknown tasks are retained as text with a warning. Order multipliers, Factory quantities and partial MPF orders are preserved; costs are recalculated from the current catalogue. **Clear** empties the regiment list.

### Logi Calculator

Use this workspace to calculate a personal production run and the materials to bring.

1. Choose **Factory 1**, **Factory 2** or **MPF**. Each button opens its saved production.
2. Drag or double-click an item to add it, then edit **Crates** directly or use **− / +**.
3. Check material totals and **Loading → Check transport capacity**.
4. When visiting both factories, enable **Load both factories** to combine their input materials into one truck load.

Each Factory category shares a four-crate limit. Reduce an existing line to make room for another item.
When a Factory is empty and the other has saved production, **copy everything from Factory 1/2** appears in the empty area. It copies the complete draft and its quantities into the displayed Factory. You can then edit each Factory independently or use **Undo** to cancel the copy.
MPF allows one item per category; choosing another replaces the current one.
See [production calculations](calculations.md#production-queues-and-loading) for crate ranges and transport capacities.

**Clear calculator** clears only the displayed production. Both factories and MPF retain independent drafts.
Loading calculates materials to bring into production; the Stockpile transport planner deals with finished goods.

## Stockpile: find shortages

Use a CSV exported from a **Seaport or Storage Depot**.

1. Open **Stockpile** and click **Load Stockpile CSV**. Paste successive exports with **Ctrl+V** in the import window, use **Paste from clipboard**, or add/drop several `.csv` / `.txt` files. The window stays open as the basket grows.
2. Choose a comparison template: **Current**, **Official (W)**, **Official (C)** or **Load file** for a JSON template.
3. Filter by **Missing / Partial / OK**, search for an item, or use **Sort by gap**.
4. In **Production needs**, click **Generate Todolist** to prepare MPF and Factory production for eligible missing items.

**Generate Todolist** opens on **MPF** and also offers **Factory** and **Farm / Prod**. Each tab has its own Discord preview, editable title and material total. **Copy Discord text** copies the active tab. The standard Factory list rounds up to four-crate orders. For instance, **11 crates** becomes **×3**, producing **12 crates**. Each line shows the cost of one order, and the total includes the multiplier. The standard Factory list covers items with a Factory recipe and no MPF recipe, even when they have another source.

Open **Farm / Prod** for a bilingual refinery and Factory briefing. **Stock used in calculation** lists the counted depots, any deducted Backline depots, and their oldest snapshot dates. Use **Calculation settings** to adjust the included roles or Backline deduction. **Depots shown in Discord** controls the briefing header. If a role has multiple depots, choose one to display.

Search the **Production plan** by item or material name. Search also reveals matches inside **MPF overrides**. Suggested priorities use stock coverage after any Backline deduction. Below 25% of target is high, below 75% is medium, and the remaining shortage is low. The refinery shows available stock, reserve target, and workshop demand in material units. Its automatic priority uses the higher of the reserve target and the workshop demand. Covered items are included by default. Clear **Include covered items** to hide them from the briefing. The briefing marks covered items and manually paused orders with ❌.

Categories with MPF orders show **Follow MPF Todolist**. Open **MPF overrides** under a category and select **Add** on an item to list it explicitly in the briefing. You can then change its priority or switch it to Factory when it has a Factory recipe. **Remove** restores its default routing and priority. Production quantities use the stock calculation. Copy the briefing into **`/11eforge create-todolist`** for the Quartermaster button.

While the Farm / Prod plan is active, its production choices apply to both detailed tabs. Items that can be made in MPF default to MPF, including the small-arms calibres. Soldier Supplies default to Factory. Eligible items can switch between MPF and Factory, and pausing production removes the order from the active plan. The Factory list uses the remaining whole-crate quantity, so **11 crates** becomes two orders of four and one order of three. **Use standard production lists** restores the standard calculation for the two detailed tabs. Briefing edits survive closing the window and opening **Edit MPF** during the current app session. When the stocks, template, or calculation settings change, the plan recalculates and flags the saved choices for review.

The window shows available Backline stock for the active tab and other needs to source separately. Titles initially follow the counted depot, prefixed with **MPF** or **FACTORY**, and can be edited independently. Shared role selection and Backline deduction apply to both MPF and Factory; Backline is never deducted twice when already included in the counted stock. These exports do not change the Production workspace drafts.

In the MPF tab, **Edit MPF** opens the preview in **Production → MPF Todolist**. A confirmation warns that the existing title and production orders will be replaced. Existing text blocks keep their content and positions, including category notes. Cancel keeps the current list; confirming opens the generated list for editing with those text blocks preserved. Calculator drafts remain independent.

Before clicking **Import**, select the snapshots to apply and check **Backline / Main / Front** once per depot. Known depots keep their saved role. Only one depot can be **Main**; moving an existing Main to Backline requires explicitly checking the confirmation in the import window.

The basket keeps the latest dated snapshot for each stockpile. Identical loaded snapshots are not selected. Older versions, or different contents with the same recorded date as a loaded snapshot, require explicit selection to replace it. Separate stockpiles within the same depot remain separate and contribute to its total. Closing the import window or **Clear basket** leaves loaded stocks unchanged.

The compact source cards show every loaded depot and its stockpile names. Each depot displays its **oldest recorded snapshot date**. Depots sharing a role appear side by side when space allows. Click **Manage** or a depot name to rename or reassign it, remove a snapshot, or check totals in a dedicated window. Changes are saved automatically; closing the window returns to the comparison. The **Snapshot comparison** link explains the limitations of imported data.

On Windows, focus the paste field and use **Win+V** to select previous copies one at a time (clipboard history must be enabled). The site only receives what you paste; it cannot browse Windows clipboard history. If clipboard access is refused, use the paste field instead.

**Transport planning** covers depot replenishment. Keep finished equipment and ammunition (including facility-made 120/150 mm), vehicles, Basic Materials, Refined Materials, Explosive Powder, Heavy Explosive Powder, Diesel and Petrol. Industrial materials/liquids and bulk resources such as Construction/Assembly Materials, Rare Metal/Alloys, oil, water, coal and salvage are outside this scope; plan their production and supply in **Facilities**. Imported snapshots and saved template targets are preserved.

The overview, Main readiness, depot totals and **Prepare transport** use this same scope. Template objectives remain visible even without stock. Supplies absent from the template appear only if some depot has positive stock; their target is **—**, while an explicit unlimited target remains **∞**. Unknown names with stock remain visible. If a template targets an excluded resource, the overview flags that objective as outside transport scope.

**Transport what's missing** retains the targets of facility-made finished goods. **Transport everything** also excludes industrial/bulk resources. The configurable exclusions apply within the transport scope; Refined Materials and Heavy Explosive Powder remain excluded from cargo by default and can be enabled explicitly.

In **Prepare transport**, all four modes use quantity-first cargo labels, such as `20 Bandages, 20 Blood Plasma and 20 12.7mm`. A shared note specifies quantities in crates, or units for assembled shippables. Train tasks retain the number of flatbed cars, for example `One train (3 flatbed cars) with …`.

The route selectors stay above the cargo list. Planned loads, optional notes and the formatted 11eForge preview appear on the right. Closing and reopening retains the plan and notes during the current session, including after switching workspace. Reloading the page clears this draft. If stocks, transport targets or exclusions change, stale reservations are removed at the next opening with an explanation; notes are retained for replanning.

**Clear**, beside **Copy list**, empties all planned routes, draft quantities and notes. Imported stocks, selected depots, hauler and cargo exclusions are kept. Confirmations can be skipped for **Prepare transport** in **Settings & data**. **Undo Clear** restores the plan, quantities and notes, including after closing and reopening the window during the same session. It remains available until you edit the plan or its route/cargo settings; reloading the page or changing stocks or targets discards this recovery copy.

**Transport everything** and **Transport what's missing** are directly available above the planned loads. They apply to the selected route and hauler; **Undo automatic plan** restores the preceding plan. Only the load list scrolls in this block, keeping these actions visible.

**Max** selects all remaining stock of an item; **Fit** selects the quantity missing at the destination, limited by remaining source stock. Flatbed, Freighter and Train automatically add vehicles as needed, including when you combine several cargo items. For example, 400 crates require seven flatbeds or two freighters. Quantities already reserved by planned loads are deducted from the available stock.

Each task describes **one load**; its final `(xN)` repeats identical loads. Different loads, including the last incomplete vehicle, are listed separately. For example, 130 crates on flatbeds become `One flatbed with 60 Bandages (x2)` and `One flatbed with 10 Bandages`.

In **Container/Shippable** mode, shipping containers can mix item types up to 60 crates total. The slots and the 11eForge list use the same packing: 20 Bandages + 20 Blood Plasma + 20 ammunition crates produce one container task. Partial containers and crated/assembled shippables remain distinct tasks.

| Status | Meaning |
| --- | --- |
| OK | Stock meets or exceeds the target. |
| Partial | Some stock is available, but below target. |
| Missing | No stock is available for this item. |
| — | The item or its quantity could not be resolved. |

Hover or focus an item's icon/name for direct production recipes. Hover or focus quantities for the crate/unit breakdown; **Escape** dismisses the tooltip.
Full facility production chains are available in **Facilities**.

The CSV is saved in this browser and restored on reload. **Clear CSV** removes it.
Older templates offer **Use crate equivalents** to switch their comparison rules explicitly; see [compatibility](calculations.md#saved-files-and-browser-storage).

## Facilities: plan a mission

1. Name the mission in the **Task force name** block. Its reusable facility profile and delivery location appear below the name.
2. Click **Add objective** to open the illustrated catalogue in a dialog. Choose **All / Warden / Colonial** in its filter area, alongside search and categories, then choose an item and set its quantity in the objective card. The faction selection is saved and retained when reopening the picker. Adding the same item increases its quantity. Escape, the close button or the backdrop closes the picker.
3. Open **Facility Settings** to name the reusable profile, set the delivery location and choose production recipes matching your buildings. **All materials** also shows core materials beyond the current mission.
4. Choose **Supply from outside** for an ingredient you will bring rather than produce. Raw resources and base vehicles are supplied by default; refinery recipes can be selected explicitly.
5. Open **Available Stock** to enter materials already allocated to the mission. These quantities are entered manually and are separate from Stockpile CSVs.
6. Use **Supplied by pipeline** for a liquid with a continuous external supply. Its finite stock input is disabled while checked, but its saved quantity is kept.
7. Review **Supplies to bring** and the production stages, then copy the **Discord Preview** or download **.txt**. Long briefings also offer numbered message copies.

**Facility Settings** and **Available Stock** sit together in the workspace bar, before **Export JSON / Load**. They open separately. Each has search and material filters; objectives are hidden from these ingredient lists.
Hidden rows keep their saved settings. Escape, Done or the backdrop closes the dialog.

Expand **Required facilities** below the objectives to see a separate row for each required building/upgrade configuration, with its base technology tier beside the name and illustrated products alongside. A building can have only one upgrade: Blast Furnace and Engineering Station therefore appear as two Metalworks rows. Base recipes remain usable in upgraded buildings and appear once; **Shared base production** can run in either compatible configuration, without adding a third unmodified building. Buildings sort by **T1 → T2 → T3**, alphabetically within each tier; buildings with independent research requirements follow separately. Extra tier/research requirements appear beside the relevant upgrade: Small Assembly Station stays T1, with **Requires Dry Dock** beside Naval Works; Metalworks stays T2, with T3 beside Engineering Station. Rows follow the page's normal scroll and update with your recipes, allocated stock and pipeline supplies. The panel starts collapsed and stays out of the Discord briefing. Check current building availability and item unlocks in game; production capacity is not estimated.

**Reset recipes** in Facility Settings resets all recipe choices. **Clear allocated stock** in Available Stock removes all allocated quantities, including hidden rows. Both ask for confirmation and offer **Undo reset** inside the window afterward.
Both preserve objectives, profile details and pipeline connections. Recipe resets also preserve allocated stock; stock resets preserve recipes. **Clear mission** preserves the reusable profile.

The global **Export JSON / Load** buttons share a mission together with its profile.
**Export profile / Import profile** in Facility Settings share only the settings.

The planner calculates materials and batches. Check the [facility calculation rules and limits](calculations.md#facility-planning) before using the plan to organize a mission.

## Tech

Open **🔧 Tech** and select a faction. Enable **Use tech tracking** to apply its research progress to MPF Todolist, Stockpiles and Facilities. You can also turn **Tech tracking** on or off from **Settings & data**. The browser keeps one Tech save with the progress for both factions.

1. Select **Load screenshots**. Add PNG, JPEG or WebP files, paste an image with **Ctrl+V**, or choose a saved image with **Win+V** from the paste field on Windows. The basket accepts several captures and skips duplicate images.
2. Keep [Clean Icons Essential](https://ashdeuzofr.itch.io/foxhole-clean-icons-essential) up to date. Open **Tips for a clear screenshot** in the import window, or read it under **Help & shortcuts → Tech**. It shows how to frame the Research rows and their status icons. An open padlock means unlocked, a document means in progress and a closed padlock means locked. The importer can also locate the Research panel in a full-screen capture.
3. Vanilla icons and English unlock notifications can also be read, with less reliable matches. The browser reads the notification locally and checks its faction. Expand **Detected unlocks** to see what was recognized and select **Apply unlocks** to record it.
4. Use **Clear** in the Tech toolbar at the start of a new war to restore starting tech and end simulations for both factions. **Undo** restores both factions' previous progress and simulations. Use **Unlock all** to simulate full research for the selected faction and **Return to tracked tech** to end that simulation.

The [starting catalogue](game-data.md#starting-tech) includes production, resources and gear supplied at spawn. These entries are available to the planning filters and hidden from **Research**. Items in **Research** start locked. Use **Unlock** or **Lock** on the item to change its status manually. Screenshot imports only add unlocks. Your imported screenshots stay in the browser during review.

**Research** follows an [estimated unlock order](game-data.md#research-order) for the selected faction and branch. The order can shift between wars. **Order unavailable** marks items whose position could not be established from the reference captures.

With **Use tech tracking** on, the Production catalogue, Stockpile comparisons and Facilities objective picker show unlocked options. Locked orders remain visible in the Production editor with a **Tech: Locked** label. Its Discord preview and exports contain the unlocked orders. **Generate Todolist** skips locked production needs. **Prepare transport** uses unlocked targets for replenishment gaps, and existing stock remains available for manual loads and **Transport everything**.

## Saving and sharing

Drafts are stored in your current browser, with no automatic synchronization between devices.
Export files to keep a copy before clearing browser data or moving to another device.

| Workspace | Share or keep a copy |
| --- | --- |
| Template | JSON for editing; PNG for an image. |
| MPF Todolist | Discord text via Copy or `.txt`; Load imports that text. |
| Logi Calculator | Saved browser drafts for Factory 1, Factory 2 and MPF. |
| Facilities | Mission JSON including its profile; profile JSON for settings alone; Discord text via Copy or `.txt`. |

Discord exports are copied manually. They do not post messages or track participants' progress automatically.

**Settings & data**, beside **Help & shortcuts** in the global navigation, lets you manage **Clear confirmations** separately for MPF Todolist, Logi Calculator, Template, stockpile CSV, comparison template, Prepare transport and Facilities actions. All confirmations are enabled by default. Uncheck an action to clear it immediately, or select **Don’t ask again for this action** when confirming its cleanup. Canceling a confirmation never saves that choice. Recheck the action in **Settings & data** to restore its confirmation. These preferences stay in this browser on this device. Undo remains available until you reload; **Undo Clear** in Prepare transport expires at the next edit to its plan or route/cargo settings.

The **Saved work** section reads the saved copies for every workspace, calculator profile and preference. It groups existing documents by workspace and shows their name, useful content summary and known save date. Other settings are acknowledged in one line; their details appear only if they need attention. Missing copies and technical storage sizes are omitted. Older copies without a recorded date are explained once, rather than repeating an unknown date on every entry. These save dates are separate from dates inside imported stockpile snapshots. Save failures are shown in the navigation and in this view; a failed write preserves the previous saved copy.

**Undo / Redo** in the workspace bar cover structural changes such as removals, replacements, imports and clears. Template history also includes icon placement/movement and background changes. Calculator histories are separate for each source and profile. Unrelated later edits are retained; a conflicting occupied icon cell, full production category or newer Main assignment prevents restoration rather than overwriting the new work. The history is bounded and stays in the current tab session; it resets on reload. Changes to the same saved document in another tab reset its history. While a transport or production-planning window is open, close it before using workspace history.

In Facilities, **Task force name** also supports Undo / Redo. Continuous typing is grouped into one step; leaving the field or pausing for more than a second starts another step. Ctrl/Cmd+Z and Ctrl+Y or Cmd+Shift+Z work while editing the name. Restoring a name updates the saved mission and Discord preview while retaining objectives and stock.

**On demand** targets retain their existing OK status in Production needs and remain hidden by **Hide OK**. The target label replaces the infinity symbol; it does not add a new category or change quantities.

In **Load template**, **Import todolist**, **Load Stockpile CSV**, **Generate Todolist**, **Prepare transport**, **Facility Settings** and **Available Stock**, drag the title bar to move the window within the viewport. Focus that bar to use arrow keys; hold Shift for larger steps and press Home to center it. Recalculating, filtering or editing retains the window position. Clicking title-bar buttons or editing the contents does not start a drag. Movement is disabled when space is insufficient. Tab stays inside the open window, Escape closes it and focus returns to its opening button.

## Keyboard shortcuts

**Help & shortcuts** opens on your current workspace. Its topic buttons let you consult Template, Production, Stockpiles or Facilities without leaving your work. The guide and keyboard shortcuts have separate areas, and EN / FR changes the help language without resetting its position. Drag the title bar to move the window, or focus it and use the arrow keys / Home. Escape, Done or the backdrop closes the help and returns focus to its opening button. Workspace shortcuts do not run behind the open help.

Confirmation windows initially focus **Cancel**. Escape closes only the confirmation in front, preserving an import window underneath; closing returns keyboard focus to the previous control. Tab stays inside the confirmation.

Scrollbars use the application's dark palette and the browser's normal width. Windows forced-colors mode uses the system scrollbar colors.

Shortcuts apply when you are not typing in an input field. On macOS, use **Cmd** instead of **Ctrl**.

| Shortcut | Action |
| --- | --- |
| Ctrl + S | Export template JSON; in Facilities, export the mission. |
| Ctrl + O | Open template loading; in Facilities, load a mission. |
| Ctrl + E | Export the template canvas as PNG. |
| Ctrl + Z | Undo the last structural action in the current workspace, outside text inputs and native dialogs. |
| Ctrl + Y / Ctrl + Shift + Z | Redo that action. |
| ? | Toggle help. |
| Escape | Close help, dialogs or active tooltips. |

## Learning

Open **Learning** for 12 illustrated guides. English is the default. Select **FR** for French. Both languages display the full article immediately. The choice and completion status are saved in this browser. Use the contents to jump to a section. Search matches both languages and ignores accents.

Each workspace and guide has a shareable address, for example `/#/learning/start`. Browser Back and Forward follow the pages you visit. Production and Facilities include interactive 120 mm exercises. These use the planning calculators without opening a workspace or modifying saved drafts.

Guide metadata lives in `src/data/fieldGuides.ts`. Inline figures use `src/data/learningFigures.ts`. The French articles in `src/data/learning.json` come from the 11e logistics export. The English articles in `src/data/learning.en.json` were machine-translated locally and need editorial review. The original screenshots were absent from the archive. Illustrations use local assets and optional Foxhole wiki references point to English pages.
