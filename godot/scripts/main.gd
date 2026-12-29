extends Node3D

const WORLD_CONFIG := "res://world/config.json"
const TILE_MANIFEST := "res://world/tiles/tiles.json"
const MAP_DATA := "res://world/map.json"
const PLAYER_SCRIPT := preload("res://scripts/player_controller.gd")
const VEHICLE_SCRIPT := preload("res://scripts/vehicle_controller.gd")
const APARTMENT_SCRIPT := preload("res://scripts/apartment_interior.gd")

var world_root: Node3D
var player: CharacterBody3D
var vehicle: VehicleBody3D
var apartment_interior: Node3D
var apartment_door_position := Vector3.ZERO
var exterior_return_position := Vector3.ZERO
var inside_apartment := false
var sun: DirectionalLight3D
var world_environment: WorldEnvironment
var rain: GPUParticles3D
var ambient_audio: AudioStreamPlayer
var pickup_audio: AudioStreamPlayer
var hud_label: Label
var mission_label: Label
var inventory_label: Label
var prompt_label: Label
var status_label: Label
var speed_label: Label
var toast_label: Label
var caches: Array[Dictionary] = []
var inventory: Dictionary = {}
var tile_records: Array[Dictionary] = []
var loaded_tile_ids: Dictionary = {}
var map_data: Dictionary = {}
var spawn_position := Vector3(-13.83, 0.0, -55.53)
var driving := false
var day_clock := 0.28
var weather_clock := 0.0
var is_raining := false
var found_count := 0
var nearby_cache: Dictionary = {}
var toast_timer := 0.0
var toast_text := ""
var stream_clock := 0.0

func _ready() -> void:
	_setup_environment()
	_load_city()
	_spawn_player()
	_spawn_vehicle()
	_create_apartment_interior()
	_create_caches()
	_setup_audio()
	_setup_weather()
	_setup_hud()
	_update_hud()
	print("Vladivostok Hidden City ready. Loaded city tiles: ", loaded_tile_ids.size())

func _process(delta: float) -> void:
	_update_day_cycle(delta)
	_update_weather(delta)
	_update_interaction()
	_update_city_streaming(delta)
	_update_hud()
	if toast_timer > 0.0:
		toast_timer -= delta
		if toast_timer <= 0.0 and is_instance_valid(toast_label):
			toast_label.visible = false

func _setup_environment() -> void:
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("#52738b")
	sky_material.sky_horizon_color = Color("#c2c7c2")
	sky_material.ground_bottom_color = Color("#303b3b")
	sky_material.ground_horizon_color = Color("#92978f")
	sky.sky_material = sky_material
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	environment.ambient_light_energy = 0.72
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.ssr_enabled = false
	environment.ssao_enabled = false
	environment.ssao_radius = 1.6
	environment.ssao_intensity = 1.35
	environment.ssil_enabled = false
	environment.sdfgi_enabled = false
	environment.volumetric_fog_enabled = false
	environment.volumetric_fog_density = 0.0012
	environment.volumetric_fog_albedo = Color("#aab5b8")
	environment.glow_enabled = false
	environment.glow_intensity = 0.22
	world_environment = WorldEnvironment.new()
	world_environment.environment = environment
	add_child(world_environment)

	sun = DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation_degrees = Vector3(-48.0, -32.0, 0.0)
	sun.light_color = Color("#fff0d9")
	sun.light_energy = 1.2
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_max_distance = 220.0
	sun.directional_shadow_split_1 = 0.08
	sun.directional_shadow_split_2 = 0.22
	sun.directional_shadow_split_3 = 0.52
	sun.light_angular_distance = 0.45
	add_child(sun)

func _load_city() -> void:
	world_root = Node3D.new()
	world_root.name = "VladivostokCity"
	add_child(world_root)
	var config: Dictionary = _read_json(WORLD_CONFIG)
	var spawn: Dictionary = config.get("spawn", {})
	spawn_position = Vector3(float(spawn.get("x", -13.83)), 0.0, float(spawn.get("z", -55.53)))
	map_data = _read_json(MAP_DATA)
	var manifest: Dictionary = _read_json(TILE_MANIFEST)
	if manifest.is_empty() or not manifest.has("tiles"):
		push_error("Не найден world/tiles/tiles.json. Сначала выполните Build Vladivostok World.")
		return
	tile_records.clear()
	for item in manifest["tiles"]:
		if item is Dictionary:
			tile_records.append(item)
	_load_nearby_tiles(spawn_position, true)

func _load_nearby_tiles(center: Vector3, initial: bool = false) -> void:
	var candidates: Array[Dictionary] = []
	for tile_data in tile_records:
		var tile_id := str(tile_data.get("id", ""))
		if tile_id.is_empty() or loaded_tile_ids.has(tile_id):
			continue
		if tile_id == "base":
			candidates.push_front(tile_data)
			continue
		var min_corner: Array = tile_data.get("min", [center.x - 100, 0, center.z - 100])
		var max_corner: Array = tile_data.get("max", [center.x + 100, 0, center.z + 100])
		var dx := maxf(maxf(float(min_corner[0]) - center.x, 0.0), center.x - float(max_corner[0]))
		var dz := maxf(maxf(float(min_corner[2]) - center.z, 0.0), center.z - float(max_corner[2]))
		if Vector2(dx, dz).length() < (190.0 if initial else 145.0):
			candidates.append(tile_data)
	candidates.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return _tile_distance(a, center) < _tile_distance(b, center))
	var limit := 18 if initial else 5
	var added := 0
	for tile_data in candidates:
		if added >= limit:
			break
		var tile_id := str(tile_data.get("id", ""))
		var tile_path := "res://world/tiles/%s.glb" % tile_id
		if not ResourceLoader.exists(tile_path):
			continue
		var packed := load(tile_path) as PackedScene
		if packed == null:
			continue
		var tile := packed.instantiate()
		tile.name = "Tile_" + tile_id
		world_root.add_child(tile)
		_add_collision_to_meshes(tile)
		loaded_tile_ids[tile_id] = tile
		added += 1

func _tile_distance(tile_data: Dictionary, center: Vector3) -> float:
	if str(tile_data.get("id", "")) == "base":
		return -1.0
	var min_corner: Array = tile_data.get("min", [center.x, 0, center.z])
	var max_corner: Array = tile_data.get("max", [center.x, 0, center.z])
	var dx := maxf(maxf(float(min_corner[0]) - center.x, 0.0), center.x - float(max_corner[0]))
	var dz := maxf(maxf(float(min_corner[2]) - center.z, 0.0), center.z - float(max_corner[2]))
	return Vector2(dx, dz).length()

func _update_city_streaming(delta: float) -> void:
	stream_clock += delta
	if stream_clock < 3.0 or player == null:
		return
	stream_clock = 0.0
	_load_nearby_tiles(vehicle.global_position if driving and vehicle else player.global_position)

func _add_collision_to_meshes(root: Node) -> void:
	if root is MeshInstance3D and root.mesh != null and root.mesh.get_surface_count() > 0:
		(root as MeshInstance3D).create_trimesh_collision()
	for child in root.get_children():
		_add_collision_to_meshes(child)

func _spawn_player() -> void:
	var ground_y := _terrain_height(spawn_position.x, spawn_position.z)
	player = CharacterBody3D.new()
	player.name = "Player"
	player.set_script(PLAYER_SCRIPT)
	player.position = Vector3(spawn_position.x, ground_y + 0.05, spawn_position.z)
	add_child(player)

func _spawn_vehicle() -> void:
	vehicle = VehicleBody3D.new()
	vehicle.name = "PlayerCar"
	vehicle.set_script(VEHICLE_SCRIPT)
	var car_position := spawn_position + Vector3(4.0, 0.0, 4.0)
	vehicle.position = Vector3(car_position.x, _terrain_height(car_position.x, car_position.z) + 0.72, car_position.z)
	vehicle.rotation.y = -0.5
	add_child(vehicle)
	vehicle.freeze = true
	vehicle.set_physics_process(false)

func _create_apartment_interior() -> void:
	var x := spawn_position.x + 15.0
	var z := spawn_position.z + 14.0
	var ground_y := _terrain_height(x, z)
	apartment_interior = Node3D.new()
	apartment_interior.name = "DetailedRussianApartmentEntrance"
	apartment_interior.set_script(APARTMENT_SCRIPT)
	apartment_interior.position = Vector3(x, ground_y + 0.25, z)
	world_root.add_child(apartment_interior)
	apartment_interior.visible = true
	apartment_door_position = apartment_interior.global_position + Vector3(0, 0, 5.2)

func _toggle_apartment() -> void:
	if player == null or apartment_interior == null:
		return
	if inside_apartment:
		inside_apartment = false
		player.global_position = exterior_return_position
		player.velocity = Vector3.ZERO
		_show_toast("Вы вышли во двор.")
		return
	if player.global_position.distance_to(apartment_door_position) > 5.5:
		_show_toast("Подойдите к двери подъезда.")
		return
	exterior_return_position = player.global_position
	apartment_interior.visible = true
	inside_apartment = true
	player.global_position = apartment_interior.global_position + Vector3(0, 0.05, 3.8)
	player.velocity = Vector3.ZERO
	_show_toast("Подъезд жилого дома. G — выйти во двор.")

func _create_caches() -> void:
	var definitions := [
		{"kind": "stone", "title": "Под камнем", "item": "Старые монеты", "amount": 3, "offset": Vector2(5.5, -4.0), "hint": "Камень лежит у края дворовой дорожки."},
		{"kind": "dumpster", "title": "У мусорного бака", "item": "Металлолом", "amount": 2, "offset": Vector2(-8.0, -7.0), "hint": "Что-то блеснуло рядом с контейнерной площадкой."},
		{"kind": "fence", "title": "У ограждения", "item": "Запчасти", "amount": 1, "offset": Vector2(12.0, 8.0), "hint": "На нижней перекладине что-то закреплено."},
		{"kind": "soil", "title": "В земле", "item": "Аптечка", "amount": 1, "offset": Vector2(-13.0, 8.5), "hint": "Земля здесь недавно потревожена."},
		{"kind": "utility", "title": "У щитка", "item": "Ключ от гаража", "amount": 1, "offset": Vector2(18.0, -5.0), "hint": "За старым техническим коробом есть ниша."}
	]
	for definition in definitions:
		var offset: Vector2 = definition["offset"]
		var x := spawn_position.x + offset.x
		var z := spawn_position.z + offset.y
		var position := Vector3(x, _terrain_height(x, z), z)
		var node := _build_cache_prop(str(definition["kind"]), position)
		world_root.add_child(node)
		caches.append({"node": node, "position": position, "title": definition["title"], "item": definition["item"], "amount": int(definition["amount"]), "hint": definition["hint"], "found": false})

func _build_cache_prop(kind: String, ground: Vector3) -> Node3D:
	var root := Node3D.new()
	root.name = "Searchable_" + kind
	root.position = ground
	var dark := _mat(Color("#252b2c"), 0.88)
	var metal := _mat(Color("#59666a"), 0.72, 0.28)
	var earth := _mat(Color("#574633"), 1.0)
	var rock := _mat(Color("#77766e"), 0.96)
	var accent := _mat(Color("#c58a4d"), 0.55, 0.25, Color("#6a3d18"))
	match kind:
		"stone":
			_add_sphere(root, "LooseStone", Vector3(0, 0.25, 0), Vector3(0.85, 0.42, 0.68), rock)
			_add_box(root, "DarkGap", Vector3(0, 0.035, 0), Vector3(0.9, 0.06, 0.75), dark)
		"dumpster":
			_add_box(root, "ContainerBody", Vector3(0, 0.68, 0), Vector3(1.35, 1.25, 1.0), metal)
			_add_box(root, "ContainerLid", Vector3(0, 1.34, 0), Vector3(1.42, 0.12, 1.06), dark)
			_add_box(root, "ContainerFront", Vector3(0, 0.75, -0.53), Vector3(0.82, 0.28, 0.035), accent)
		"fence":
			_add_box(root, "FencePostA", Vector3(-0.75, 0.72, 0), Vector3(0.12, 1.45, 0.12), dark)
			_add_box(root, "FencePostB", Vector3(0.75, 0.72, 0), Vector3(0.12, 1.45, 0.12), dark)
			_add_box(root, "FenceRailTop", Vector3(0, 1.2, 0), Vector3(1.6, 0.12, 0.12), metal)
			_add_box(root, "FenceRailLow", Vector3(0, 0.45, 0), Vector3(1.6, 0.1, 0.12), metal)
			_add_box(root, "CacheTag", Vector3(0.48, 0.36, -0.08), Vector3(0.18, 0.12, 0.06), accent)
		"soil":
			_add_sphere(root, "EarthMound", Vector3(0, 0.12, 0), Vector3(0.9, 0.2, 0.7), earth)
			_add_box(root, "BuriedCase", Vector3(0, 0.12, 0), Vector3(0.5, 0.15, 0.4), dark)
			_add_box(root, "CaseLatch", Vector3(0, 0.2, -0.22), Vector3(0.12, 0.06, 0.04), accent)
		"utility":
			_add_box(root, "UtilityCabinet", Vector3(0, 0.82, 0), Vector3(0.72, 1.6, 0.42), metal)
			_add_box(root, "CabinetDoor", Vector3(0, 0.82, -0.225), Vector3(0.58, 1.38, 0.035), dark)
			_add_box(root, "CabinetHandle", Vector3(0.2, 0.8, -0.26), Vector3(0.05, 0.22, 0.04), accent)
	var marker := MeshInstance3D.new()
	var marker_mesh := SphereMesh.new()
	marker_mesh.radius = 0.09
	marker_mesh.height = 0.18
	marker.mesh = marker_mesh
	marker.position = Vector3(0, 1.8, 0)
	marker.material_override = accent
	root.add_child(marker)
	return root

func _add_box(parent: Node3D, node_name: String, at: Vector3, size: Vector3, material: Material) -> void:
	var instance := MeshInstance3D.new()
	instance.name = node_name
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh.material = material
	instance.mesh = mesh
	instance.position = at
	parent.add_child(instance)

func _add_sphere(parent: Node3D, node_name: String, at: Vector3, scale: Vector3, material: Material) -> void:
	var instance := MeshInstance3D.new()
	instance.name = node_name
	var mesh := SphereMesh.new()
	mesh.radius = 0.5
	mesh.height = 1.0
	mesh.radial_segments = 20
	mesh.rings = 12
	instance.mesh = mesh
	instance.position = at
	instance.scale = scale
	instance.material_override = material
	parent.add_child(instance)

func _update_interaction() -> void:
	if player == null:
		return
	nearby_cache = {}
	if driving:
		if prompt_label:
			prompt_label.text = "F — выйти из автомобиля    SPACE — тормоз"
		return
	if inside_apartment:
		if prompt_label:
			prompt_label.text = "G — выйти во двор"
		return
	if player.global_position.distance_to(apartment_door_position) < 5.5:
		if prompt_label:
			prompt_label.text = "G — войти в подъезд"
		return
	var nearest_distance := 3.4
	for cache in caches:
		if bool(cache["found"]):
			continue
		var distance := player.global_position.distance_to(cache["position"] + Vector3(0, 0.5, 0))
		if distance < nearest_distance:
			nearest_distance = distance
			nearby_cache = cache
	if prompt_label:
		prompt_label.text = "E — осмотреть: " + str(nearby_cache.get("title", "")) if not nearby_cache.is_empty() else "F — сесть за руль рядом с автомобилем"

func _unhandled_input(event: InputEvent) -> void:
	if not event is InputEventKey or not event.pressed or event.echo:
		return
	if event.keycode == KEY_E:
		_search_cache()
	elif event.keycode == KEY_F:
		_toggle_vehicle()
	elif event.keycode == KEY_G:
		_toggle_apartment()

func _search_cache() -> void:
	if driving or nearby_cache.is_empty():
		return
	var cache := nearby_cache
	if player.has_method("play_pickup_animation"):
		player.call("play_pickup_animation")
	cache["found"] = true
	var node: Node3D = cache["node"]
	if is_instance_valid(node):
		node.queue_free()
	var item := str(cache["item"])
	var amount := int(cache["amount"])
	inventory[item] = int(inventory.get(item, 0)) + amount
	found_count += 1
	_show_toast("Найдено: %s × %d" % [item, amount])
	_play_pickup_sound()
	if found_count >= caches.size():
		_show_toast("Задание выполнено: двор полностью обследован. Все находки в инвентаре.")
	_update_hud()

func _toggle_vehicle() -> void:
	if player == null or vehicle == null:
		return
	if driving:
		var exit_position := vehicle.global_position + vehicle.global_transform.basis.x * 2.2
		player.global_position = Vector3(exit_position.x, _terrain_height(exit_position.x, exit_position.z) + 0.05, exit_position.z)
		player.set_physics_process(true)
		player.visible = true
		var player_camera := player.get("camera") as Camera3D
		var vehicle_camera := vehicle.get("camera") as Camera3D
		if player_camera:
			player_camera.current = true
		if vehicle_camera:
			vehicle_camera.current = false
		vehicle.freeze = true
		vehicle.set_physics_process(false)
		driving = false
		_show_toast("Вы вышли из автомобиля.")
		return
	if player.global_position.distance_to(vehicle.global_position) > 5.0:
		_show_toast("Подойдите ближе к автомобилю.")
		return
	driving = true
	player.set_physics_process(false)
	player.visible = false
	var player_camera := player.get("camera") as Camera3D
	if player_camera:
		player_camera.current = false
	vehicle.freeze = false
	vehicle.set_physics_process(true)
	var vehicle_camera := vehicle.get("camera") as Camera3D
	if vehicle_camera:
		vehicle_camera.current = true
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	_show_toast("Вы за рулём. W/S — газ и тормоз, A/D — поворот, SPACE — ручной тормоз.")

func _setup_weather() -> void:
	rain = GPUParticles3D.new()
	rain.name = "Rain"
	rain.amount = 1400
	rain.lifetime = 1.35
	rain.emitting = false
	var process_material := ParticleProcessMaterial.new()
	process_material.direction = Vector3(0.05, -1.0, 0.02)
	process_material.initial_velocity_min = 17.0
	process_material.initial_velocity_max = 23.0
	process_material.gravity = Vector3(0, -2.0, 0)
	process_material.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	process_material.emission_box_extents = Vector3(28, 1, 28)
	rain.process_material = process_material
	var rain_mesh := QuadMesh.new()
	rain_mesh.size = Vector2(0.025, 0.65)
	var rain_material := StandardMaterial3D.new()
	rain_material.albedo_color = Color(0.62, 0.76, 0.86, 0.42)
	rain_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	rain_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rain_mesh.material = rain_material
	rain.draw_pass_1 = rain_mesh
	add_child(rain)
	rain.position = spawn_position + Vector3(0, 15, 0)

func _update_weather(delta: float) -> void:
	weather_clock += delta
	if weather_clock > 210.0:
		weather_clock = 0.0
		is_raining = randf() < 0.38
		rain.emitting = is_raining
		_show_toast("Погода изменилась: " + ("дождь" if is_raining else "облачно"))
	if is_instance_valid(rain) and is_instance_valid(player):
		rain.global_position = (vehicle.global_position if driving else player.global_position) + Vector3(0, 14, 0)

func _update_day_cycle(delta: float) -> void:
	day_clock = fmod(day_clock + delta / 720.0, 1.0)
	var angle := day_clock * TAU
	var daylight := clampf(sin(angle - PI * 0.5) * 0.5 + 0.5, 0.035, 1.0)
	sun.rotation = Vector3(deg_to_rad(-12.0 - daylight * 62.0), deg_to_rad(-35.0), 0.0)
	sun.light_energy = 0.08 + daylight * 1.35
	sun.light_color = Color("#ffb978").lerp(Color("#fff2df"), daylight)
	world_environment.environment.ambient_light_energy = 0.18 + daylight * 0.62
	if daylight < 0.18:
		world_environment.environment.background_energy_multiplier = 0.38
	else:
		world_environment.environment.background_energy_multiplier = 1.0

func _setup_audio() -> void:
	ambient_audio = AudioStreamPlayer.new()
	ambient_audio.name = "CityAmbience"
	ambient_audio.stream = _make_wind_loop()
	ambient_audio.volume_db = -31.0
	add_child(ambient_audio)
	ambient_audio.play()
	pickup_audio = AudioStreamPlayer.new()
	pickup_audio.name = "PickupSound"
	pickup_audio.volume_db = -12.0
	add_child(pickup_audio)

func _make_wind_loop() -> AudioStreamWAV:
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = 11025
	stream.stereo = false
	var count := 11025
	var data := PackedByteArray()
	data.resize(count * 2)
	var rng := RandomNumberGenerator.new()
	rng.seed = 1312026
	var filtered := 0.0
	for i in range(count):
		filtered = lerpf(filtered, rng.randf_range(-1.0, 1.0), 0.045)
		data.encode_s16(i * 2, int(filtered * 1500.0))
	stream.data = data
	stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
	stream.loop_begin = 0
	stream.loop_end = count
	return stream

func _play_pickup_sound() -> void:
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = 22050
	stream.stereo = false
	var count := 4400
	var data := PackedByteArray()
	data.resize(count * 2)
	for i in range(count):
		var t := float(i) / 22050.0
		var envelope := exp(-t * 8.0)
		var sample := int(sin(TAU * (620.0 + t * 280.0) * t) * envelope * 8500.0)
		data.encode_s16(i * 2, sample)
	stream.data = data
	pickup_audio.stream = stream
	pickup_audio.play()

func _setup_hud() -> void:
	var layer := CanvasLayer.new()
	layer.name = "HUD"
	add_child(layer)
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer.add_child(root)
	var panel_style := StyleBoxFlat.new()
	panel_style.bg_color = Color(0.025, 0.045, 0.06, 0.88)
	panel_style.border_width_left = 3
	panel_style.border_color = Color("#d99b59")
	panel_style.content_margin_left = 18
	panel_style.content_margin_right = 18
	panel_style.content_margin_top = 13
	panel_style.content_margin_bottom = 13
	var panel := PanelContainer.new()
	panel.position = Vector2(22, 20)
	panel.custom_minimum_size = Vector2(370, 168)
	panel.add_theme_stylebox_override("panel", panel_style)
	root.add_child(panel)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", 7)
	panel.add_child(stack)
	hud_label = _new_label("VLADIVOSTOK  ·  HIDDEN CITY", 18, Color("#f1eee7"))
	stack.add_child(hud_label)
	mission_label = _new_label("ЗАДАНИЕ  ·  Осмотри двор и найди 5 тайников", 13, Color("#e3ad70"))
	stack.add_child(mission_label)
	inventory_label = _new_label("ИНВЕНТАРЬ  ·  пусто", 12, Color("#c3cdd2"))
	stack.add_child(inventory_label)
	status_label = _new_label("ПОГОДА  ·  ясно    ВРЕМЯ  ·  день", 11, Color("#98aab4"))
	stack.add_child(status_label)
	var right_panel := PanelContainer.new()
	right_panel.anchor_left = 1.0
	right_panel.anchor_right = 1.0
	right_panel.offset_left = -240
	right_panel.offset_right = -22
	right_panel.offset_top = 20
	right_panel.offset_bottom = 78
	right_panel.add_theme_stylebox_override("panel", panel_style)
	root.add_child(right_panel)
	speed_label = _new_label("ПЕШКОМ  ·  0 км/ч", 15, Color("#e3ad70"))
	right_panel.add_child(speed_label)
	prompt_label = _new_label("WASD — движение  ·  SHIFT — бег  ·  E — осмотр  ·  F — автомобиль", 13, Color("#f1eee7"))
	prompt_label.anchor_left = 0.5
	prompt_label.anchor_right = 0.5
	prompt_label.anchor_top = 1.0
	prompt_label.anchor_bottom = 1.0
	prompt_label.offset_left = -330
	prompt_label.offset_right = 330
	prompt_label.offset_top = -62
	prompt_label.offset_bottom = -22
	prompt_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(prompt_label)
	toast_label = _new_label("", 17, Color("#f4eee5"))
	toast_label.anchor_left = 0.5
	toast_label.anchor_right = 0.5
	toast_label.anchor_top = 0.18
	toast_label.anchor_bottom = 0.18
	toast_label.offset_left = -300
	toast_label.offset_right = 300
	toast_label.offset_top = 0
	toast_label.offset_bottom = 42
	toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_label.visible = false
	root.add_child(toast_label)

func _new_label(text_value: String, size: int, color: Color) -> Label:
	var label := Label.new()
	label.text = text_value
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", color)
	return label

func _update_hud() -> void:
	if not is_instance_valid(hud_label):
		return
	hud_label.text = "VLADIVOSTOK  ·  HIDDEN CITY"
	mission_label.text = "ЗАДАНИЕ  ·  " + ("Двор обследован — все находки собраны" if found_count >= caches.size() else "Найди тайники: %d / %d" % [found_count, caches.size()])
	var items := PackedStringArray()
	for item_name in inventory.keys():
		items.append("%s × %d" % [str(item_name), int(inventory[item_name])])
	inventory_label.text = "ИНВЕНТАРЬ  ·  " + (", ".join(items) if not items.is_empty() else "пусто")
	var daylight := clampf(sin(day_clock * TAU - PI * 0.5) * 0.5 + 0.5, 0.0, 1.0)
	var time_name := "ночь" if daylight < 0.16 else ("вечер" if daylight < 0.36 else ("утро" if daylight < 0.62 else "день"))
	status_label.text = "ПОГОДА  ·  %s    ВРЕМЯ  ·  %s" % ["дождь" if is_raining else "переменная облачность", time_name]
	if driving and is_instance_valid(vehicle):
		speed_label.text = "ЗА РУЛЁМ  ·  %d км/ч" % int(vehicle.linear_velocity.length() * 3.6)
	else:
		speed_label.text = "ПЕШКОМ  ·  %d км/ч" % int(player.velocity.length() * 3.6 if player else 0)

func _show_toast(message: String) -> void:
	toast_text = message
	toast_timer = 3.0
	if is_instance_valid(toast_label):
		toast_label.text = message
		toast_label.visible = true

func _terrain_height(x: float, z: float) -> float:
	var terrain: Dictionary = map_data.get("terrain", {})
	if terrain.is_empty() or not terrain.has("dm") or not terrain.has("n"):
		return 0.0
	var n := int(terrain["n"])
	var step := float(terrain.get("step", 1.0))
	if n < 2 or step <= 0.0:
		return 0.0
	var fx := clampf((x - float(terrain.get("x0", 0.0))) / step, 0.0, float(n) - 1.00001)
	var fz := clampf((z - float(terrain.get("z0", 0.0))) / step, 0.0, float(n) - 1.00001)
	var ix := int(floor(fx))
	var iz := int(floor(fz))
	var tx := fx - float(ix)
	var tz := fz - float(iz)
	var heights: Array = terrain["dm"]
	var a := lerpf(float(heights[iz * n + ix]), float(heights[iz * n + ix + 1]), tx)
	var b := lerpf(float(heights[(iz + 1) * n + ix]), float(heights[(iz + 1) * n + ix + 1]), tx)
	return lerpf(a, b, tz) / 10.0

func _read_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return {}
	var parsed = JSON.parse_string(file.get_as_text())
	return parsed if parsed is Dictionary else {}

func _mat(color: Color, roughness: float, metallic: float = 0.0, emission: Color = Color.BLACK) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	if emission != Color.BLACK:
		material.emission_enabled = true
		material.emission = emission
	return material
