# رسالة إلى المحادثة التالية (اقرأها أولًا)

آخر تحديث: 2026-12-28. ابدأ بها ثم `README.md`. ملف `HANDOFF.md` يخص المسار القديم (توليد المجسمات من الصور) وحده.

**طريقة الاستئناف:** ارفع المشروع مضغوطًا وقل: «اقرأ NEXT_CHAT.md وأكمل».

## صاحب المشروع وطريقة العمل
- خاطبه بالعربية الفصحى فقط، بردود قصيرة تناسب شاشة الهاتف.
- يريد أن يتم كل شيء على الهاتف. سلّم ملف zip يرفعه إلى GitHub، ويبني GitHub Actions ملف APK.
- لا تقل إن شيئًا يعمل ما لم تشغّله، واذكر ما لم يُختبر.

## الرؤية
استوديو نمذجة للهاتف مستوحى من قدرات Blender لا من واجهته: لمس سهل، دقة هندسية، تعديل غير هدّام، عمل دون إنترنت، والذكاء الاصطناعي اختياري. الهدف: مبانٍ ومدن وأشخاص وتنانين ومركبات وأثاث.

الفكرة: «ابنِ بالأجزاء، وانحت التفاصيل»: وضع بناء (جدران ونوافذ وأسقف)، ووضع هيكل (عظام بسُمك للشخصيات)، ووضع نحت.

## البنية المستهدفة
- React وTypeScript وThree.js وReact Three Fiber وCapacitor.
- مستند المشهد (`src/editor/doc.ts`) مصدر الحقيقة، لا محرك العرض. كل تعديل يمر عبر `commit` ليبقى التراجع صحيحًا.
- لاحقًا: محرك هندسة مستقل عن الواجهة داخل Web Workers، وManifold-3D للعمليات المنطقية، وmeshoptimizer، وRust/WASM عند الحاجة فقط، وIndexedDB للتخزين.

## خارطة الطريق
| المرحلة | المحتوى |
|---|---|
| 0 الأساس | تدقيق، نموذج المشهد، حفظ محلي، واجهة |
| 1 المحرر | أشكال (منها الهرم والكبسولة والمضلع)، تحديد، تحويل، دقة، تكرار، تجميع، تراجع، حفظ وتحميل، استيراد وتصدير GLB |
| 2 الهندسة | تحديد رأس وحافة ووجه، Extrude وInset وBevel وLoop Cut، عمليات منطقية، مكدس معدّلات (Mirror وArray...)، التقاط متقدم |
| 3 البناء | مولّد مبانٍ بمعاملات وطُرز، أجزاء قابلة للتعديل، شجرة المشهد، instancing، مشاهد ضخمة |
| 4 النحت والشخصيات | فُرش، تناظر، إعادة تشبيك، أقنعة، نماذج أساس للشخصيات |
| 5 الجودة | خامات PBR، ‏UV، إضاءة وكاميرات، OBJ وSTL وGLTF |
| 6 متقدم | Rigging وحركة، تضاريس وبيئات، مساعدة الذكاء الاصطناعي |

متطلبات عامة: أوضاع أداء/متوازن/جودة، حفظ تلقائي واستعادة وإصدارات لملف المشروع، ولا أزرار وهمية.

اختبارات القبول: (أ) مبنى من خمسة طوابق يُكرر ويُحفظ ويُصدّر. (ب) مجسم بأبعاد دقيقة بعمليات قابلة للتعديل. (ج) رأس منحوت. (د) حي كبير بأداء مقبول. (هـ) كل ذلك باللمس فقط.

## آخر خطوة منفذة
أول نسخة من المحرر في `apps/web/src/editor` (ملفات `doc.ts` و`Editor.tsx` و`editor.css`)، وصارت الشاشة الرئيسية عبر `src/main.tsx`، والتوليد بالذكاء خلف زر.

فيها: ستة أشكال، تحديد، تحريك وتدوير ومقاس بالمقبض وبالأرقام، التقاط، لون، تكرار، حذف، تراجع وإعادة، حفظ تلقائي لمشروع واحد في `localStorage`، تصدير GLB.

**اختُبر:** `typecheck` و`test` (تسعة اختبارات) و`build`.

**لم يُختبر:** الواجهة على متصفح أو هاتف، وبناء APK، وتصدير GLB (قد لا يعمل داخل WebView، والحل المحتمل إضافتا Capacitor Filesystem وShare).

## الخطوة التالية
1. اطلب نتيجة تجربة APK: هل البناء أخضر؟ هل التحديد والسحب والأرقام والتصدير تعمل؟ وأصلح ما يظهر.
2. أكمل المرحلة 1: التجميع، الأشكال الناقصة، استيراد GLB، عدة مشاريع بصور مصغرة، إخفاء وقفل وإعادة تسمية.
3. ثم المرحلة 2.

## تنبيهات
- `index.html` في الجذر ومجلدا `frontend` و`web` تبدو نسخًا رُفعت خطأً، والبناء يعتمد `apps/web`. لا تحذفها دون إذن.
- ملف المشروع رقم إصداره 1، وأي تغيير في شكله يحتاج ترحيلًا.

## تحديث: التوليد بالكود (2026-12-28)
- `engine/`: محرك Rust يشغّل شيفرة Rhai (تشبه Rust، وليست Rust كاملة) ويعيد الأجزاء.
- الملف المبني `apps/web/src/code/engine.wasm` مرفوع مع المشروع، وGitHub Actions لا يعيد بناءه.
- إعادة البناء بعد تعديل Rust: `cargo test --lib && cargo build --release --target wasm32-unknown-unknown` ثم انسخ الملف إلى المسار أعلاه.
- الواجهة: `src/code/` (`CodePanel.tsx` و`run.ts` وفيه تعليمات الذكاء) و`src/editor/geo.ts`.
- اختُبر: اختبارا Rust، و11 اختبارًا للويب (منها تشغيل المحرك الفعلي)، و`build`. لم يُختبر على هاتف.
- التالي: تجربة المستخدم، ثم عمليات منطقية (طرح ودمج)، وبثق مضلع، ومرايا، وتجميع الأجزاء المولدة، وتشغيل الشيفرة في Web Worker.

- أضيف: `extrude` و`finish` وانعكاسات الاستوديو، ومثال سيارة (زر «سيارة»). الجودة لم تبلغ مستوى الألعاب؛ ينقصها: أسطح منحنية ناعمة، وعمليات طرح، وخامات بالصور، ومعالجة لاحقة.

- أضيف `loft` (سطح ناعم عبر مقاطع، مع أقواس عجلات) وأعيد بناء مثال السيارة به. التالي: قص النوافذ والفتحات (Manifold)، ثم مكتبة أجزاء، ثم الخامات والإضاءة. المستهدف جودة تصوير احترافية ولم تتحقق بعد.

## تحديث: نواة التوليد بالكود (2026-12-28، المحادثة الثانية)
- جديد في المحرك: `skin` و`prism` و`sweep` و`subd` و`hull` و`smooth`، والعمليات `cut` و`join` و`common` و`inset` و`drape` و`radial` و`mirror`، وخامات جاهزة.
- الهندسة في `apps/web/src/editor/kernel.ts` (Manifold وthree-mesh-bvh)، والتصوير في `studio.tsx`، والتصدير GLB وOBJ وSTL في `export.ts`.
- مثال السيارة صار في `apps/web/src/code/car.rhai` (الملف `car.rhai` في الجذر قديم).
- لرؤية نتيجة أي شيفرة دون هاتف: `scripts/render.mjs` (الاستعمال مكتوب في أوله). هذه أهم أداة لتحسين الجودة: اكتب، صوّر، انظر، أصلح.
- بناء المحرك: `engine/build.sh`.
- اختُبر: 4 اختبارات Rust، و16 اختبار ويب، و`typecheck` و`build`، والواجهة في متصفح Chromium بمقاس هاتف (تشغيل وإعادة تحميل وتصدير).
- لم يُختبر: بناء APK، والأداء على هاتف حقيقي، ومشاركة الملفات داخل WebView.
- المتبقي للجودة: خامات بالصور (نسيج الكربون، الكتابة على الإطارات)، تصيير بتتبع الأشعة، مقصورة داخلية وزجاج شفاف، وتشغيل البناء في Web Worker.

## تحديث: أسطح NURBS (2026-12-28، المحادثة الثالثة)

### ما أضيف
- `apps/web/src/geometry/nurbs.ts`: وحدة بلا تبعيات. تقييم NURBS بأوزان، ومشتقات أولى وثانية، ونواقل وانحناء تحليلية، وUV، وتقسيم تكيفي بسماحية، وحواف حادة، وسماكة تعطي قشرة مغلقة.
- دالة `nurbs(صفوف, درجة_u, درجة_v, سماكة)` في Rhai، ونوع `nurbs` في التطبيق، ومثال `docs/examples/nurbs_hood.rhai`.
- إصلاح: تجاوز 3000 جزء صار خطأً واضحًا بعد أن كان الزائد يُحذف بصمت.
- GitHub Actions يعيد الآن بناء `engine.wasm` من مصدر Rust في كل مرة (مع اختبارات Rust).

### ما اختُبر
- اختبارات `nurbs.test.ts` الثمانية، بأداة بديلة تحاكي vitest (node:test) لأن المكتبات غير متوفرة، وفحص أنواع `nurbs.ts` وحده.
- صورة خطوط انعكاس للسطح بأداة WebGL مؤقتة، لا بعارض التطبيق.
- المحرك القديم المرفق: سكربت السيارة يولّد 220 جزءًا.

### لم يُختبر
- ترجمة Rust المعدّل واختباراته، و`vitest` و`typecheck` و`build` للمشروع، وربط `kernel.ts`، والقص عبر Manifold، والمثال داخل التطبيق، وAPK.
- `engine.wasm` المرفق **قديم**: لا يعرف `nurbs` حتى يُعاد بناؤه (`engine/build.sh` أو GitHub Actions)، واختبارا `nurbs` في `code.test.ts` والمحرك يعتمدان على ذلك.

### حدود معروفة
- العقد منتظمة دائمًا من السكربت (لا دائرة كاملة تامة، بل ربع دائرة).
- لا قص بمنحنيات على السطح (trimming) ولا مطابقة G1/G2 بين رقعتين.
- فحص التقاطع الذاتي للسماكة محلي (انقلاب المثلثات) فقط.

### الخطوة التالية
1. رفع المشروع ومراجعة سجل GitHub Actions وإصلاح ما يظهر.
2. رقع متجاورة بمطابقة G2، ثم قص الأسطح بمنحنيات (فتحات الأبواب والنوافذ).
3. نقل بناء الهندسة إلى Web Worker.

ملاحظة: صور Porsche المرجعية المذكورة في وصف المشروع لم تصل إلى هذه المحادثة.

## تحديث: الإنجليزية ووصل G2 (2026-12-28)
- **التطبيق إنجليزي فقط** بطلب صاحب المشروع (الواجهة والأخطاء والتعليمات وتعليقات السكربتات). الردود عليه تبقى بالعربية.
- أكد صاحب المشروع أن التطبيق يفتح على هاتفه (لقطة 1:42 بالواجهة العربية). لم يتأكد بعد أي نسخة هي، ولا أن `nurbs` يعمل عليه.
- `apps/web/src/code/prelude.rhai`: الدالة `match_g2(a, b, degree)`، تُلحق بعد سكربت المستخدم.
- زر **Surfaces** يحمّل مثال `surfaces.rhai` (لوحان موصولان). حل محل `docs/examples/nurbs_hood.rhai`.
- اختُبر: `join.test.ts` (7) على محرك wasm المرفق، و`nurbs.test.ts` (8)، بأداة بديلة عن vitest. وصورة انعكاس من أداة مؤقتة.
- لم يُختبر: الترجمة داخل التطبيق المبني، و`typecheck` و`build`، و`code.test.ts`، وزر Surfaces على الجهاز.
- حدود `match_g2`: على حافة u فقط (نهاية a مع بداية b)، وتستبدل أول ثلاثة صفوف من b فقد يتغير شكله، وترفض الأوزان المتذبذبة.
- الخطوة التالية: قص الأسطح بمنحنيات (أبواب ونوافذ).

## تحديث: أول بناء على GitHub (2026-12-28)
- البناء رقم 20 (مستودع Puck-0/3d): ترجمة Rust و`typecheck` و31 من 32 اختبارًا نجحت. فشل اختبار "reports script errors" لأن إلحاق `prelude.rhai` كسر السكربت الذي لا ينتهي بفاصلة منقوطة.
- أُصلح في `run.ts`، وأضيف اختبار في `code.test.ts`. تُحقق منه على محرك wasm، ولم يُعد تشغيل GitHub بعد.
- خطوتا `npm run build` وبناء APK لم تُنفذا بعد على النسخة الجديدة.

## Phase 01, first slice (2026-12-28)
- Done: project format v2 (v1 upgraded on load), id validation, autosave backup/recovery, Save/Open of project.json, Scene panel (rename, hide, lock). Hidden parts are left out of exports.
- Conventions: Y up, right-handed; rotation stored in degrees; transforms are currently all world-space.
- Verified: tsc, vite build, 35/36 tests. The NURBS script test fails locally because the committed engine.wasm is stale; CI rebuilds it (not verified here).
- Not done: parent-child hierarchy, groups, pivots, cameras/lights in the document, Editor split into modules, Android device test.
- Next: add parentId with world matrices to rendering and export, with tests. Do not start Phase 02 before this.

## Phase 01, batch 2: hierarchy
- Done: `parent` on items (`src/editor/tree.ts`), local transforms, parent picker in the Scene panel, export keeps the hierarchy.
- Next: groups and pivot points, then cameras/lights in the document, then splitting Editor.tsx.

## Phase 01, batch 3
- Done: group kind, Group button, move/center pivot for groups, duplicate copies the subtree.
- Next: cameras and lights in the document, then splitting Editor.tsx.

## Phase 01, batch 4
- Done: saved cameras and key-light settings in the document (`src/editor/views.tsx`).
- Next: split Editor.tsx, update README, verify the CI build and test on a phone.

## Phase 01, batch 5
- Done: Editor split (storage, ScenePanel, Parts), README architecture section.
- Next: verify the CI build (engine.wasm rebuild, NURBS test) and test on a phone before Phase 02.

## Phase 02, batch 1
- Done: twist/taper/bend modifiers and mesh check (`src/editor/deform.ts`).
- Phase 01 save/export fix is not yet confirmed on device.
- Next: array and mirror modifiers, then extrude/inset/bevel, then script access.

## Phase 02, batch 2
- Done: mirror and array modifiers (`src/editor/repeat.ts`). Overlapping copies are not booleaned together.
- Next: face/edge selection, then extrude/inset/bevel.

## Phase 02, batch 3
- Done: flat-face picking with inset and extrude (`src/editor/faces.ts`).
- Next: edge selection and bevel.

## Phase 02, batch 4
- Done: single convex-edge chamfer (`src/editor/bevel.ts`). Rounded bevel is not implemented.
- Next: splines (Bezier/B-spline) for loft and sweep.

## Phase 02, batch 5
- Done: bezier, bspline, catmull in `src/code/prelude.rhai`, tested with tube.
- Next: loft and Coons patch.

## Phase 02, batch 6
- Done: coons() in the prelude. Its use with nurbs() is not verified locally (stale wasm).
- Next: surface quality controls (crease angle, smoothing).

## Phase 02, batch 7
- Done: smooth and crease modifiers (`src/editor/surface.ts`).
- Next: kernel reliability and background processing.

## Phase 02, batch 8
- Done: scripts run in a Web Worker with Stop and a 60 s limit. Geometry building is still on the main thread.
- Next: script access to modifiers and demo scenes.

## Phase 02, batch 9
- Done: demo scene with a closed-mesh test. Script access to modifiers needs a Rust change (not done).
