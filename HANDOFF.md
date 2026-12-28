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

## حالة التسليم النهائية (2026-12-28)
هذا القسم أحدث من كل ما قبله.

**المتبقي من التجميل:** أيقونات للشريط العلوي والتبويبات وأدوات التحريك؛ طي الشريط السفلي؛ رموز تصميم مشتركة بدل الألوان المباشرة في `editor.css`؛ تلميحات وانتقالات وتنسيق رسائل الخطأ والنجاح؛ إعادة تصميم From Photos؛ فحص الشاشات الواسعة. جزر الأدوات العائمة لم تُنفَّذ عمدًا.

**أفكار مقترحة لم يوافق عليها المستخدم بعد:** نقر بإصبعين للتراجع وبثلاثة للإعادة؛ اهتزاز عند المحاذاة؛ نقر مزدوج للتقريب؛ زر مشاركة؛ منظور بالجيروسكوب؛ صورة مرجعية من الكاميرا؛ واقع معزز. قد يحتاج الاهتزاز في APK إلى إذن VIBRATE.

**الفحص:** `cd apps/web && npm ci && npm run build && npm test`. النتيجة المعروفة 68/69، واختبار NURBS كان فاشلًا قبل التعديلات.

## دفعة التجميل (2026-12-28)
هذا القسم أحدث من كل ما قبله.

**أُنجز:**
1. أيقونات مع اسم تحتها للشريط العلوي وتبويبات العمل وأدوات التحريك.
2. زر «Hide tools / Show tools» يطوي الشريط السفلي؛ الأدوات تُخفى ولا تُزال، فتبقى القيم.
3. رموز تصميم في `src/index.css` (`:root`) يستعملها `editor.css` وTailwind. رسائل موحدة (`editor/Notice.tsx`): خطأ ونجاح وتقرير. نجاح الحفظ والتصدير لا يظهر إن أُلغيت المشاركة (`saveFile` يعيد `false`). تلميحات `title` تظهر بالفأرة فقط.
4. From Photos: ترويسة واحدة مع زر رجوع، أزرار لمس أكبر، زر التوليد ثابت أسفل الإعدادات، بطاقة تقدم في الوسط.
5. الشاشات الواسعة: عرض أدوات الشريط السفلي محدود بـ720px. الهاتف الأفقي: الأدوات في عمود جانبي.

**أخطاء أُصلحت:** شريط رفع الصورة كان لا يختفي؛ نص المفتش («Type»، «Position») كان بلون الخطأ؛ فشل حذف صورة أو تغيير زاويتها كان صامتًا.

**التحقق:** البناء ناجح. 72 من 73 (الفاشل NURBS كالسابق). 4 اختبارات جديدة في `tests/ui.test.ts`. فُحصت الواجهة في Chromium آلي على 360×740 و740×360 و900×640 و1280×800، وFrom Photos مع الخادم المحلي في وضع المحاكاة.

**لم يُختبر:** هاتف حقيقي أو APK أو لمس حقيقي أو أداء أو ورقة المشاركة، ولا توليد حقيقي.

**ملاحظات مفتوحة (تحتاج موافقة المستخدم):**
- عارض From Photos (`components/Viewport.tsx`) يحمّل ملف الإضاءة HDR من الإنترنت، فيفشل دونه.
- في الفحص الآلي ظهر النموذج في العارض أسود وأكبر من الشاشة، في النسخة الأصلية أيضًا؛ استُعمل فيه HDR بديل، فقد يكون السبب منه.

## المرحلة 2 من خارطة الطريق: الأدوات الناقصة (2026-12-28)
هذا القسم أحدث من كل ما قبله.

**أضيف (تبويب Geometry):**
- **Vertex:** اضغط قرب نقطة ثم اسحب الأسهم أو اكتب X/Y/Z (`mesh.ts`, `VertexTools.tsx`).
- **Loop cut:** قص بمستوى عمودي على X أو Y أو Z مع موضع وحجم للحلقة. ليس تتبعًا لحلقة حواف كما في Blender.
- **Combine:** Join وSubtract وIntersect بين قطعتين، وSeparate لاستعادتهما (`combine.ts`).
- **Snap to:** شبكة 0.05/0.1/0.25/0.5 أو رؤوس القطع الأخرى (في Modeling).

**حدود:** بعد تعديل الرؤوس أو القص تتعطل أدوات Face وEdge حتى تزال. ولا يعمل Vertex وLoop cut مع deform أو mirror أو array أو smooth. ولا يشمل الدمج المجموعات.

**التحقق:** `tests/mesh.test.ts` (8 من 8) بأداة بديلة عن vitest، وفحص أنواع صارم لـ`mesh.ts`، وتجميع esbuild للتطبيق.
**لم يُختبر:** `npm run typecheck` و`vitest` و`build` بالمكتبات الحقيقية، والدمج (Manifold)، والواجهة، والهاتف.

## إكمال البنود الجزئية في المرحلة 2 (2026-12-28)
هذا القسم أحدث من كل ما قبله. أكد المستخدم أن بناء النسخة السابقة وتجربتها على الهاتف نجحا.

**أضيف:**
- **Edge: move, loop cut:** تحديد أي حافة وتحريكها، وLoop cut يتتبع الوجوه الرباعية ويتوقف عند المثلثات (`mesh.ts`).
- **Plane cut:** هو Loop cut السابق بعد تغيير اسمه، وصار يقص الوجوه كاملة.
- **مكدس المعدّلات** (`stack.ts`, `Modifiers.tsx`): إضافة وتكرار وتعطيل وحذف وإعادة ترتيب. المشاريع القديمة تُقرأ بترتيبها السابق.
- **Snap to:** حواف ووجوه القطع الأخرى.

**حدود:** الرباعيات تُستنتج من المثلثات، فقد تفشل في الأشكال المشوهة كثيرًا. تحديد الوجه للمسطح فقط. الالتقاط يقرّب رؤوس القطعة المتحركة إلى الهدف، لا العكس.

**التحقق:** 27 اختبارًا (mesh وstack وdoc وproject) بأداة بديلة عن vitest، وتجميع esbuild. **لم يُختبر:** typecheck وbuild بالمكتبات الحقيقية، والواجهة، والهاتف.
