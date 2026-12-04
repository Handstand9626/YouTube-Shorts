--!strict
-- Farben, Schriften und Animationen der Benutzeroberfläche an einer Stelle.

local Theme = {
	headingFont = Enum.Font.FredokaOne,
	bodyFont = Enum.Font.BuilderSansMedium,
	boldFont = Enum.Font.BuilderSansBold,

	-- Die UI ist für diese Auflösung gebaut und wird per UIScale an den Bildschirm angepasst.
	designSize = Vector2.new(1280, 720),
	minScale = 0.55,
	maxScale = 1.4,

	colors = {
		panel = Color3.fromRGB(22, 42, 62),
		panelLight = Color3.fromRGB(34, 60, 86),
		card = Color3.fromRGB(42, 72, 102),
		cardLight = Color3.fromRGB(56, 92, 126),
		stroke = Color3.fromRGB(120, 200, 220),
		text = Color3.fromRGB(255, 255, 255),
		muted = Color3.fromRGB(176, 202, 222),
		dark = Color3.fromRGB(12, 24, 36),
		accent = Color3.fromRGB(38, 196, 186),
		gold = Color3.fromRGB(255, 205, 64),
		green = Color3.fromRGB(78, 206, 104),
		red = Color3.fromRGB(232, 80, 80),
		orange = Color3.fromRGB(255, 160, 60),
		blue = Color3.fromRGB(64, 150, 255),
		disabled = Color3.fromRGB(96, 110, 124),
	},

	tween = {
		fast = TweenInfo.new(0.15, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
		pop = TweenInfo.new(0.25, Enum.EasingStyle.Back, Enum.EasingDirection.Out),
		slow = TweenInfo.new(0.4, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
	},
}

return Theme
