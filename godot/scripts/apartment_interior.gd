extends Node3D

var wall_material: StandardMaterial3D
var concrete_material: StandardMaterial3D
var tile_material: StandardMaterial3D
var dark_metal: StandardMaterial3D
var painted_metal: StandardMaterial3D
var wood_material: StandardMaterial3D
var glass_material: StandardMaterial3D
var light_material: StandardMaterial3D

func _ready() -> void:
	_create_materials()
	_build_shell()
	_build_floor_details()
	_build_entrance_door()
	_build_mailboxes_and_intercom()
	_build_stairs()
	_build_services_and_props()
	_build_lighting()

func _create_materials() -> void:
	var wall_noise := FastNoiseLite.new()
	wall_noise.frequency = 0.035
	wall_noise.fractal_octaves = 4
	var wall_texture := NoiseTexture2D.new()
	wall_texture.width = 512
	wall_texture.height = 512
	wall_texture.noise = wall_noise
	wall_material = StandardMaterial3D.new()
	wall_material.albedo_color = Color("#c2b9a7")
	wall_material.albedo_texture = wall_texture
	wall_material.roughness = 0.96

	var concrete_noise := FastNoiseLite.new()
	concrete_noise.frequency = 0.06
	concrete_noise.fractal_octaves = 3
	var concrete_texture := NoiseTexture2D.new()
	concrete_texture.width = 256
	concrete_texture.height = 256
	concrete_texture.noise = concrete_noise
	concrete_material = StandardMaterial3D.new()
	concrete_material.albedo_color = Color("#77756d")
	concrete_material.albedo_texture = concrete_texture
	concrete_material.roughness = 0.98

	tile_material = StandardMaterial3D.new()
	tile_material.albedo_color = Color("#aaa99d")
	tile_material.roughness = 0.78

	dark_metal = _material(Color("#252b2d"), 0.72, 0.48)
	painted_metal = _material(Color("#59666a"), 0.55, 0.32)
	wood_material = _material(Color("#654b35"), 0.82, 0.0)
	glass_material = _material(Color("#253b43"), 0.16, 0.18)
	light_material = _material(Color("#fff0c7"), 0.35, 0.0, Color("#ffe4a3"))

func _build_shell() -> void:
	_box("ConcreteFloor", Vector3(0, -0.18, 0), Vector3(8.2, 0.36, 10.2), concrete_material, true)
	_box("CeilingSlab", Vector3(0, 7.55, 0), Vector3(8.2, 0.24, 10.2), concrete_material, true)
	_box("LeftWall", Vector3(-4.05, 3.72, 0), Vector3(0.22, 7.5, 10.2), wall_material, true)
	_box("RightWall", Vector3(4.05, 3.72, 0), Vector3(0.22, 7.5, 10.2), wall_material, true)
	_box("BackWall", Vector3(0, 3.72, -5.05), Vector3(8.2, 7.5, 0.22), wall_material, true)
	_box("FrontWallLeft", Vector3(-2.85, 3.72, 5.05), Vector3(2.4, 7.5, 0.22), wall_material, true)
	_box("FrontWallRight", Vector3(2.85, 3.72, 5.05), Vector3(2.4, 7.5, 0.22), wall_material, true)
	_box("FrontWallAboveDoor", Vector3(0, 6.85, 5.05), Vector3(3.3, 1.25, 0.22), wall_material, true)
	_box("LeftSkirting", Vector3(-3.91, 0.16, 0), Vector3(0.055, 0.32, 9.8), dark_metal, false)
	_box("RightSkirting", Vector3(3.91, 0.16, 0), Vector3(0.055, 0.32, 9.8), dark_metal, false)
	_box("BackSkirting", Vector3(0, 0.16, -4.91), Vector3(7.8, 0.32, 0.055), dark_metal, false)
	_box("FrontWainscotLeft", Vector3(-2.8, 0.48, 4.9), Vector3(2.25, 0.92, 0.05), painted_metal, false)
	_box("FrontWainscotRight", Vector3(2.8, 0.48, 4.9), Vector3(2.25, 0.92, 0.05), painted_metal, false)

func _build_floor_details() -> void:
	for x in range(-4, 5):
		_box("FloorGroutX_%d" % x, Vector3(float(x) * 0.8, 0.008, 0), Vector3(0.018, 0.012, 9.8), dark_metal, false)
	for z in range(-5, 6):
		_box("FloorGroutZ_%d" % z, Vector3(0, 0.008, float(z) * 0.8), Vector3(7.8, 0.012, 0.018), dark_metal, false)
	for i in range(7):
		var y := 0.55 + float(i) * 0.9
		_box("LeftWallPanelLine_%d" % i, Vector3(-3.91, y, 0), Vector3(0.035, 0.025, 9.75), painted_metal, false)
		_box("RightWallPanelLine_%d" % i, Vector3(3.91, y, 0), Vector3(0.035, 0.025, 9.75), painted_metal, false)

func _build_entrance_door() -> void:
	_box("DoorFrameLeft", Vector3(-0.82, 1.12, 4.88), Vector3(0.12, 2.24, 0.22), dark_metal, false)
	_box("DoorFrameRight", Vector3(0.82, 1.12, 4.88), Vector3(0.12, 2.24, 0.22), dark_metal, false)
	_box("DoorFrameTop", Vector3(0, 2.22, 4.88), Vector3(1.75, 0.12, 0.22), dark_metal, false)
	_box("SteelEntranceDoor", Vector3(-0.68, 1.05, 4.68), Vector3(1.28, 2.08, 0.09), painted_metal, false)
	_box("DoorInnerInset", Vector3(-0.68, 1.08, 4.615), Vector3(1.02, 1.72, 0.035), dark_metal, false)
	_box("DoorKickPlate", Vector3(-0.68, 0.22, 4.59), Vector3(1.05, 0.25, 0.025), painted_metal, false)
	_box("DoorHandle", Vector3(-0.18, 1.02, 4.55), Vector3(0.045, 0.18, 0.06), light_material, false)
	_sphere("DoorPeephole", Vector3(-0.68, 1.63, 4.55), 0.035, dark_metal)
	_box("DoorNumberPlate", Vector3(-1.35, 2.0, 4.88), Vector3(0.5, 0.22, 0.035), dark_metal, false)
	_label("EntranceLabel", "ПОДЪЕЗД 1", Vector3(-1.35, 2.0, 4.84), 0.12, Color("#e7d4b8"))
	_box("EntryMat", Vector3(0, 0.025, 4.25), Vector3(1.65, 0.045, 0.62), dark_metal, false)
	_box("ExteriorConcreteLanding", Vector3(0, -0.08, 5.55), Vector3(2.35, 0.18, 1.45), concrete_material, true)
	_box("ExteriorStepLower", Vector3(0, -0.19, 6.25), Vector3(2.15, 0.18, 0.45), concrete_material, true)
	_box("ExteriorStepUpper", Vector3(0, -0.10, 5.95), Vector3(2.25, 0.12, 0.38), concrete_material, true)
	_box("EntranceCanopy", Vector3(0, 2.55, 5.48), Vector3(2.45, 0.16, 1.35), dark_metal, false)
	_rod("CanopySupportLeft", Vector3(-1.05, 0.1, 5.95), Vector3(-1.05, 2.5, 5.95), 0.045, painted_metal)
	_rod("CanopySupportRight", Vector3(1.05, 0.1, 5.95), Vector3(1.05, 2.5, 5.95), 0.045, painted_metal)
	_label("ExteriorEntranceNumber", "1", Vector3(0.92, 2.1, 5.0), 0.22, Color("#f0d7b1"))

func _build_mailboxes_and_intercom() -> void:
	_box("MailboxBackplate", Vector3(-3.82, 1.55, 2.5), Vector3(0.12, 1.55, 2.65), dark_metal, false)
	for row in range(4):
		for col in range(3):
			var y := 0.98 + float(row) * 0.36
			var z := 1.55 + float(col) * 0.72
			_box("Mailbox_%d_%d" % [row, col], Vector3(-3.72, y, z), Vector3(0.24, 0.31, 0.64), painted_metal, false)
			_box("MailboxSlot_%d_%d" % [row, col], Vector3(-3.585, y + 0.035, z), Vector3(0.018, 0.025, 0.38), dark_metal, false)
			_box("MailboxLabel_%d_%d" % [row, col], Vector3(-3.585, y - 0.08, z), Vector3(0.018, 0.045, 0.24), light_material, false)
	_box("IntercomBody", Vector3(-3.72, 2.65, 4.1), Vector3(0.22, 0.62, 0.34), dark_metal, false)
	_box("IntercomScreen", Vector3(-3.585, 2.78, 4.1), Vector3(0.025, 0.16, 0.22), glass_material, false)
	for i in range(8):
		_sphere("IntercomButton_%d" % i, Vector3(-3.57, 2.55 - float(i / 4) * 0.12, 3.99 + float(i % 4) * 0.07), 0.018, light_material)
	_box("NoticeBoard", Vector3(3.82, 1.72, 3.1), Vector3(0.08, 1.35, 1.75), wood_material, false)
	_box("NoticePaperA", Vector3(3.765, 1.92, 2.72), Vector3(0.018, 0.48, 0.48), _material(Color("#d7d0bc"), 0.95, 0), false)
	_box("NoticePaperB", Vector3(3.765, 1.44, 3.32), Vector3(0.018, 0.38, 0.68), _material(Color("#b8c2c0"), 0.95, 0), false)
	_label("NoticeTitle", "ОБЪЯВЛЕНИЯ", Vector3(3.73, 2.27, 3.1), 0.10, Color("#f0e2c7"))

func _build_stairs() -> void:
	var stair_mat := _material(Color("#8d8980"), 0.9, 0.0)
	var tread_mat := _material(Color("#a6a092"), 0.86, 0.0)
	for flight in range(2):
		var base_y := float(flight) * 2.85
		var z_side := -1.65 if flight % 2 == 0 else 1.65
		for step in range(13):
			var t := float(step)
			var x := -2.65 + t * 0.28 if flight % 2 == 0 else 2.65 - t * 0.28
			var y := base_y + t * 0.205 + 0.11
			_box("StairRiser_%d_%d" % [flight, step], Vector3(x, y, z_side), Vector3(0.31, 0.22, 1.22), stair_mat, true)
			_box("StairTread_%d_%d" % [flight, step], Vector3(x, y + 0.115, z_side), Vector3(0.34, 0.035, 1.28), tread_mat, false)
		_box("StairLanding_%d" % flight, Vector3(0, base_y + 2.8, -0.05), Vector3(2.5, 0.18, 2.2), concrete_material, true)
		var rail_x := -1.0 if flight % 2 == 0 else 1.0
		for post in range(7):
			var px := -2.7 + float(post) * 0.43 if flight % 2 == 0 else 2.7 - float(post) * 0.43
			var py := base_y + float(post) * 0.29 + 0.62
			_rod("StairRailPost_%d_%d" % [flight, post], Vector3(px, py - 0.52, z_side + rail_x * 0.66), Vector3(px, py + 0.52, z_side + rail_x * 0.66), 0.025, dark_metal)
		_rod("StairHandrail_%d" % flight, Vector3(-2.8 if flight % 2 == 0 else 2.8, base_y + 0.75, z_side + rail_x * 0.66), Vector3(2.8 if flight % 2 == 0 else -2.8, base_y + 3.25, z_side + rail_x * 0.66), 0.045, painted_metal)
	_box("StairwellUpperWall", Vector3(0, 5.9, -4.72), Vector3(7.8, 3.2, 0.18), wall_material, true)

func _build_services_and_props() -> void:
	_rod("HeatingPipeLeft", Vector3(-3.65, 0.2, -3.8), Vector3(-3.65, 7.2, -3.8), 0.055, painted_metal)
	_rod("HeatingPipeRight", Vector3(3.65, 0.2, -3.8), Vector3(3.65, 7.2, -3.8), 0.055, painted_metal)
	_box("ElectricalCabinet", Vector3(3.78, 1.65, -1.0), Vector3(0.22, 1.8, 1.05), painted_metal, false)
	_box("ElectricalCabinetDoor", Vector3(3.645, 1.65, -1.0), Vector3(0.025, 1.62, 0.88), dark_metal, false)
	for row in range(3):
		for col in range(2):
			var y := 1.15 + float(row) * 0.42
			var z := -1.22 + float(col) * 0.42
			_box("ElectricMeter_%d_%d" % [row, col], Vector3(3.62, y, z), Vector3(0.035, 0.28, 0.28), light_material, false)
	_box("FireCabinet", Vector3(-3.78, 1.2, -1.0), Vector3(0.18, 0.85, 0.72), _material(Color("#7f3028"), 0.75, 0.1), false)
	_label("FireCabinetLabel", "ПОЖАРНЫЙ КРАН", Vector3(-3.66, 1.2, -1.0), 0.075, Color("#f1e7d9"))
	_box("OldBenchSeat", Vector3(2.95, 0.48, 2.0), Vector3(0.68, 0.09, 1.5), wood_material, false)
	for z in [1.45, 2.55]:
		_rod("BenchLeg", Vector3(2.95, 0.08, z), Vector3(2.95, 0.45, z), 0.035, dark_metal)
	_box("FloorDrain", Vector3(2.4, 0.018, -3.0), Vector3(0.22, 0.02, 0.22), dark_metal, false)
	for i in range(4):
		_rod("Cable_%d" % i, Vector3(-3.72 + float(i) * 0.07, 6.95, 4.2), Vector3(-3.72 + float(i) * 0.07, 6.7, -4.5), 0.012, dark_metal)

func _build_lighting() -> void:
	for z in [-3.3, 0.0, 3.1]:
		var fixture := MeshInstance3D.new()
		fixture.name = "FluorescentFixture"
		var mesh := BoxMesh.new()
		mesh.size = Vector3(1.25, 0.08, 0.22)
		fixture.mesh = mesh
		fixture.position = Vector3(0, 7.36, z)
		fixture.material_override = light_material
		add_child(fixture)
		var light := OmniLight3D.new()
		light.position = Vector3(0, 6.95, z)
		light.light_color = Color("#f4dfb8")
		light.light_energy = 1.25
		light.omni_range = 7.5
		light.shadow_enabled = true
		add_child(light)
	var entry_light := OmniLight3D.new()
	entry_light.position = Vector3(0, 2.7, 3.9)
	entry_light.light_color = Color("#f6d8a4")
	entry_light.light_energy = 0.8
	entry_light.omni_range = 5.0
	add_child(entry_light)

func _box(node_name: String, at: Vector3, size: Vector3, material: Material, collision: bool = false) -> void:
	var mesh_instance := MeshInstance3D.new()
	mesh_instance.name = node_name
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh_instance.mesh = mesh
	mesh_instance.position = at
	mesh_instance.material_override = material
	add_child(mesh_instance)
	if collision:
		var body := StaticBody3D.new()
		body.name = node_name + "_Collision"
		var shape_node := CollisionShape3D.new()
		var shape := BoxShape3D.new()
		shape.size = size
		shape_node.shape = shape
		body.position = at
		body.add_child(shape_node)
		add_child(body)

func _rod(node_name: String, a: Vector3, b: Vector3, radius: float, material: Material) -> void:
	var direction := b - a
	var instance := MeshInstance3D.new()
	instance.name = node_name
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = direction.length()
	mesh.radial_segments = 10
	instance.mesh = mesh
	instance.position = (a + b) * 0.5
	instance.quaternion = Quaternion(Vector3.UP, direction.normalized())
	instance.material_override = material
	add_child(instance)

func _sphere(node_name: String, at: Vector3, radius: float, material: Material) -> void:
	var instance := MeshInstance3D.new()
	instance.name = node_name
	var mesh := SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius * 2.0
	instance.mesh = mesh
	instance.position = at
	instance.material_override = material
	add_child(instance)

func _label(node_name: String, text_value: String, at: Vector3, font_size: float, color: Color) -> void:
	var label := Label3D.new()
	label.name = node_name
	label.text = text_value
	label.position = at
	label.font_size = int(font_size * 100.0)
	label.modulate = color
	label.pixel_size = 0.004
	add_child(label)

func _material(color: Color, roughness: float, metallic: float, emission: Color = Color.BLACK) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	if emission != Color.BLACK:
		material.emission_enabled = true
		material.emission = emission
	return material
