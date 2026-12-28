# 3D Studio handoff (read this first, then NEXT_CHAT.md and README.md)

## The user
Works only from an Android phone. Reply in Arabic, short. App text and source docs stay in English.
They upload the project to GitHub; Actions builds the APK. No desktop tools.

## Working rules
- Change the existing project; deliver the whole project as a zip. Never replace it with a new app.
- One small batch per reply: implement, add a test, run `npx tsc --noEmit`, `npx vitest run`, `npx vite build`, then package.
- Report honestly: what was done, what was tested, what was not. Never claim a device test.
- Ask the user to test on the phone; they send screenshots.
- Active app: `apps/web`. Geometry kernel: `engine/` (Rust), prebuilt `engine.wasm`, rebuilt by CI.
- One test (NURBS script) fails locally only because the committed wasm is stale; NURBS works in the CI build.
- There was no Rust compiler in the chat environment, so avoid untested engine changes.

## Done
- Phase 01: document v2, autosave recovery, Save/Open, hierarchy, groups, pivots, cameras and light, module split.
- Phase 02: face inset/extrude, convex edge bevel (round), smooth/crease, twist/taper/bend, mirror, array, curve and Coons functions, scripts in a worker, mesh check, demo scene.
- Edit drafts: unapplied extrude/bevel values are kept per part until Apply or Reset.

## Confirmed on the phone
Script runs (car example, NURBS), groups, Open of the demo scene.
## Not confirmed
Save/export share sheet, face/edge highlight, sliders, drafts, curve functions.

- Tapping another face or edge applies the pending draft (`retarget.ts`). Not confirmed on the phone.

## Missing
- Vertex mode (agreed idea: show points, select one, drag with arrows, saved with undo).
- Drag faces by finger, multi-selection, bevel of adjacent corners.
- Weld, merge, split, subdivide, dissolve, bridge, offset, solidify, lattice, self-intersection check.
- Script access to modifiers (needs Rust). Geometry building off the main thread.
- Phase 01: collections, instancing, light objects, saved render settings, asset and performance modules.

## Next
1. Fix whatever the phone test shows. 2. Vertex mode. Phase 03 has not been sent in detail yet.

## إعادة تصميم الواجهة (2026-12-28): المرحلة 1
المرجع: MASTER PROMPT — 3D Studio Interface Redesign (26 قسمًا، 8 مراحل).

**أُنجز:** ألوان رمادية وزرقاء، شريط علوي بقائمة، تبويبات أوضاع العمل، شريط سفلي يتغير حسب الوضع، ومنزلقات للمواد. التعديل في `apps/web/src/editor/Editor.tsx` و`editor.css`.

**التحقق:** البناء ناجح، و68 اختبارًا من 69 ناجحة. الفاشل (`builds a NURBS shell…`) يفشل في النسخة الأصلية أيضًا. لم تُختبر الواجهة بصريًا.

**المرحلة 2 (أُنجزت):** شجرة مشهد هرمية مع بحث (`ScenePanel.tsx`) ومفتش سياقي (`Inspector.tsx`).

**المرحلة 3 (أُنجزت):** أيقونات الأشكال، أداة التحديد، حقول قابلة للسحب (`Scrub.tsx`) بدقة Fine/Normal/Coarse وReset. السحب متاح في الشريط السفلي فقط، لا في المفتش.

**المرحلة 4 (أُنجزت):** أقسام قابلة للطي للمعدِّلات ومعلومات الشبكة، وتعطيل Face/Edge مع ذكر السبب. كما أُصلح التمرير الجانبي على الهاتف.

**المرحلة 5 (أُنجزت):** `Materials.tsx` بسبع خامات جاهزة (قيمها مطابقة للمحرّك) ومنزلقات حية مع Reset، وإضاءة استوديو أثناء تعديل المواد.

**المرحلة 6 (أُنجزت):** لوحة `Studio` بإضاءة مباشرة وقيم رقمية، وحفظ مناظر الكاميرا وتسميتها وحذفها، والالتقاط والتصدير.

**المرحلة 7 (أُنجزت):** محرر كود بتلوين ومطابقة أقواس ومسافة بادئة (`code/Source.tsx`)، وتبويب دوال، وخطوات مرقمة في From Photos (لم تُختبر مع خادم).

**المرحلة 8 (أُنجزت معظمها):** قائمة دائرية باللمس المطوّل (`Radial.tsx`)، ولوحتان ثابتتان على الشاشات من 900px، وتحديد أزرق يختفي في Materials وStudio.

**المتبقي:** جزر الأدوات العائمة، واختبار على جهاز حقيقي للمس والأداء، وشاشة From Photos مع خادم.
