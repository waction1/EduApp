# کتابخانه‌ی scene3d

کد معلم در sandbox اجرا می‌شود و باید متغیری به نام `scene` بسازد. خروجی فقط JSON نسخه‌ی ۱ است (schema: `packages/shared/scene.schema.json`).

```python
from scene3d import Scene

scene = Scene.projectile("پرتاب توپ", description="زاویه را تغییر دهید", duration=6)
scene.param("angle", value=45, min=5, max=85)
scene.goal("برد ۳۰ متر", metric="range", target=30, tolerance=1)
scene.object("flag", shape="cylinder", position=(30, 0.75, 0), size=0.5, color="#ef4444", label="هدف", draggable=True)
scene.video(duration=8, fps=30)
scene.camera(0, (16, 9, 34), (16, 5, 0)).camera(8, (30, 12, 36), (18, 4, 0))
scene.set_param(3.5, "angle", 45).set_param(4.5, "angle", 60)
scene.label(0, 3, "نقطه پرتاب", (0, 1.5, 0))
scene.subtitle(0, 3.5, "زاویه ۴۵ درجه بیشترین برد را دارد")
```

## قالب‌ها و پارامترها
| سازنده | پارامترها | معیارهای قابل استفاده در goal |
|---|---|---|
| `Scene.projectile` | v0, angle, g | x, y, speed, range, maxHeight, flightTime |
| `Scene.pendulum` | length, theta0, g | angle, omega, period, energy |
| `Scene.spring` | mass, k, amplitude | x, speed, period, kinetic, potential |
| `Scene.incline` | angle, mu, mass, g | acceleration, speed, distance, normal, friction |
| `Scene.collision` | m1, m2, v1, v2, e | v1, v2, momentum, kinetic |
| `Scene.custom` | تعریف با `param` | t |
| `Scene.molecule(name=)` | H2, O2, N2, H2O, CO2, CH4, NH3 | atoms, bonds, stable |
| `Scene.molecule_builder(elements=)` | عنصرهای H تا Ar (۲ تا ۱۲ اتم) | stable |
| `Scene.atom(element=)` | H تا Ar | z, massNumber, electrons, outer |
| `Scene.reaction(name=)` | water, methane, salt | progress, atoms |

## متدها
- `param(id, value=, min=, max=, step=, label=, unit=)`
- `object(id, shape=sphere|box|cylinder, position=(x,y,z), size=, color=#rrggbb, label=, draggable=)`
- `goal(text, metric=, target=, tolerance=)`
- `interactions(rotate=, zoom=, drag=, vectors=, graph=)`
- `video(duration≤30, fps=24|30)`, `camera`, `set_param`, `label`, `subtitle`

## فرمول حرکت
هر مؤلفه‌ی `position` می‌تواند عبارتی از `t` و شناسه‌ی پارامترها باشد: `+ - * / ^`، پرانتز، `sin cos tan sqrt abs exp log floor min max`، `pi e`. حداکثر ۲۰۰ نویسه. eval استفاده نمی‌شود.

## قاعده‌ی زمان ویدیو
مقدار پارامتر بین دو `set_param` به‌صورت خطی تغییر می‌کند و در مدت تغییر، ساعت شبیه‌سازی صفر می‌ماند؛ پس از آن شبیه‌سازی از نو آغاز می‌شود. برچسب‌ها و زیرنویس‌ها در بازه‌ی [t, end) دیده می‌شوند.
