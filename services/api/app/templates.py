MANIM = [
    {"id": "function", "title": "رسم تابع", "code": '''from manim import *


class FunctionScene(Scene):
    def construct(self):
        title = Text("نمودار تابع درجه دوم", font="Vazirmatn", font_size=36).to_edge(UP)
        axes = Axes(x_range=[-3, 3, 1], y_range=[-1, 9, 2], x_length=8, y_length=5)
        graph = axes.plot(lambda x: x ** 2, color=YELLOW)
        formula = MathTex("y = x^2", color=YELLOW).next_to(axes, RIGHT, buff=0.1)
        self.play(Write(title), Create(axes))
        self.play(Create(graph), FadeIn(formula))
        self.wait(1)
'''},
    {"id": "geometry", "title": "هندسه: فیثاغورس", "code": '''from manim import *


class PythagorasScene(Scene):
    def construct(self):
        tri = Polygon(ORIGIN, RIGHT * 4, RIGHT * 4 + UP * 3, color=BLUE).move_to(ORIGIN)
        title = Text("قضیه فیثاغورس", font="Vazirmatn", font_size=40).to_edge(UP)
        formula = MathTex("3^2 + 4^2 = 5^2").to_edge(DOWN)
        self.play(Write(title), Create(tri))
        self.play(Write(formula))
        self.wait(1)
'''},
    {"id": "derivative", "title": "مشتق: خط مماس", "code": '''from manim import *


class DerivativeScene(Scene):
    def construct(self):
        title = Text("مشتق یعنی شیب خط مماس", font="Vazirmatn", font_size=36).to_edge(UP)
        axes = Axes(x_range=[-3, 3, 1], y_range=[-2, 8, 2], x_length=8, y_length=5)
        f = lambda x: x ** 2
        x = ValueTracker(-2)
        graph = axes.plot(f, color=BLUE)

        def tangent():
            a = x.get_value()
            return axes.plot(lambda u: 2 * a * (u - a) + f(a), x_range=[a - 1, a + 1], color=RED)

        line = always_redraw(tangent)
        dot = always_redraw(lambda: Dot(axes.c2p(x.get_value(), f(x.get_value())), color=RED))
        self.play(Write(title), Create(axes), Create(graph))
        self.add(line, dot)
        self.play(x.animate.set_value(2), run_time=4)
        self.wait(1)
'''},
]

SCENE3D = [
    {"id": "projectile", "title": "فیزیک: پرتابی", "code": '''from scene3d import Scene

scene = Scene.projectile("پرتاب توپ", description="زاویه و سرعت را تغییر دهید")
scene.param("angle", value=45).param("v0", value=18)
scene.goal("کاری کن توپ ۳۰ متر دورتر فرود بیاید", metric="range", target=30, tolerance=1)
scene.object("flag", shape="cylinder", position=(30, 0.75, 0), size=0.5, color="#ef4444", label="هدف", draggable=True)
scene.video(duration=8)
scene.camera(0, (16, 9, 34), (16, 5, 0)).camera(8, (30, 12, 36), (18, 4, 0))
scene.set_param(3.5, "angle", 45).set_param(4.5, "angle", 60)
scene.label(0, 3, "نقطه پرتاب", (0, 1.5, 0))
scene.subtitle(0, 3.5, "پرتاب با زاویه ۴۵ درجه بیشترین برد را دارد")
scene.subtitle(3.5, 8, "حالا زاویه را به ۶۰ درجه می‌بریم")
'''},
    {"id": "pendulum", "title": "فیزیک: آونگ", "code": '''from scene3d import Scene

scene = Scene.pendulum("آونگ ساده", duration=10)
scene.param("length", value=3)
scene.video(duration=8).subtitle(0, 8, "دوره تناوب به طول آونگ بستگی دارد")
'''},
    {"id": "spring", "title": "فیزیک: جرم و فنر", "code": '''from scene3d import Scene

scene = Scene.spring("نوسان جرم و فنر", duration=10)
scene.video(duration=8).subtitle(0, 8, "انرژی بین فنر و جسم جابه‌جا می‌شود")
'''},
    {"id": "incline", "title": "فیزیک: سطح شیبدار", "code": '''from scene3d import Scene

scene = Scene.incline("سطح شیبدار", duration=4)
scene.goal("کاری کن شتاب ۲ متر بر مجذور ثانیه شود", metric="acceleration", target=2, tolerance=0.2)
'''},
    {"id": "collision", "title": "فیزیک: برخورد", "code": '''from scene3d import Scene

scene = Scene.collision("برخورد دو گوی", duration=4)
scene.param("e", value=0.8)
'''},
    {"id": "molecule", "title": "شیمی: مولکول آماده", "code": '''from scene3d import Scene

scene = Scene.molecule("مولکول آب", name="H2O", duration=6)
scene.video(duration=6)
scene.camera(0, (0, 2, 7)).camera(3, (6, 2, 3)).camera(6, (0, 2, 7))
scene.subtitle(0, 6, "آب از دو اتم هیدروژن و یک اتم اکسیژن ساخته شده است")
'''},
    {"id": "builder", "title": "شیمی: ساخت مولکول", "code": '''from scene3d import Scene

scene = Scene.molecule_builder("مولکول آب بساز", elements=["O", "H", "H"])
scene.goal("همه ظرفیت‌ها را کامل کن", metric="stable", target=1, tolerance=0)
'''},
    {"id": "atom", "title": "شیمی: ساختار اتم", "code": '''from scene3d import Scene

scene = Scene.atom("اتم کربن", element="C", duration=8)
'''},
    {"id": "reaction", "title": "شیمی: واکنش ساده", "code": '''from scene3d import Scene

scene = Scene.reaction("تشکیل آب", name="water", duration=5)
scene.video(duration=5).subtitle(0, 5, "اتم‌ها از بین نمی‌روند؛ فقط آرایش آن‌ها عوض می‌شود")
'''},
]
