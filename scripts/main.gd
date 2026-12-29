extends Node3D

const WORLD_CONFIG := "res://world/config.json"
const TILE_MANIFEST := "res://world/tiles/tiles.json"
const PLAYER_SCRIPT := preload("res://scripts/player_controller.gd")

var world_root: Node3D
var player: CharacterBody3D
var loaded_tiles := 0

func _ready() -> void:
	_setup_environment()
	_load_city()
	_spawn_player()
	_setup_hud()
	print("Vladivostok world ready. GLB tiles: ", loaded_tiles)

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
	environment.ambient_light_energy = 0.65
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.ssr_enabled = true
	environment.ssao_enabled = true
	environment.ssil_enabled = true
	environment.sdfgi_enabled = true
	environment.volumetric_fog_enabled = true
	environment.volumetric_fog_density = 0.0015
	environment.volumetric_fog_albedo = Color("#aab5b8")
	var world_environment := WorldEnvironment.new()
	world_environment.environment = environment
	add_child(world_environment)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation_degrees = Vector3(-48.0, -32.0, 0.0)
	sun.light_color = Color("#fff0d9")
	sun.light_energy = 1.15
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_max_distance = 220.0
	sun.light_angular_distance = 0.6
	add_child(sun)

func _load_city() -> void:
	world_root = Node3D.new()
	world_root.name = "VladivostokCity"
	add_child(world_root)
	if not FileAccess.file_exists(TILE_MANIFEST):
		push_error("Не найден манифест тайлов: " + TILE_MANIFEST)
		return
	var manifest_file := FileAccess.open(TILE_MANIFEST, FileAccess.READ)
	var manifest = JSON.parse_string(manifest_file.get_as_text())
	if not manifest is Dictionary or not manifest.has("tiles"):
		push_error("Некорректный world/tiles/tiles.json")
		return
	for tile_data in manifest["tiles"]:
		var tile_id: String = str(tile_data.get("id", ""))
		if tile_id.is_empty():
			continue
		var tile_path := "res://world/tiles/%s.glb" % tile_id
		if not ResourceLoader.exists(tile_path):
			push_warning("Отсутствует тайл: " + tile_path)
			continue
		var packed := load(tile_path) as PackedScene
		if packed == null:
			push_warning("Не удалось импортировать GLB: " + tile_path)
			continue
		var tile := packed.instantiate()
		tile.name = "Tile_" + tile_id
		world_root.add_child(tile)
		_add_collision_to_meshes(tile)
		loaded_tiles += 1

func _add_collision_to_meshes(root: Node) -> void:
	if root is MeshInstance3D and root.mesh != null:
		var mesh_instance := root as MeshInstance3D
		if mesh_instance.mesh.get_surface_count() > 0:
			mesh_instance.create_trimesh_collision()
	for child in root.get_children():
		_add_collision_to_meshes(child)

func _spawn_player() -> void:
	var config_file := FileAccess.open(WORLD_CONFIG, FileAccess.READ)
	var config = JSON.parse_string(config_file.get_as_text()) if config_file else {}
	var spawn: Dictionary = config.get("spawn", {}) if config is Dictionary else {}
	player = CharacterBody3D.new()
	player.name = "Player"
	player.set_script(PLAYER_SCRIPT)
	player.position = Vector3(float(spawn.get("x", -13.83)), 8.0, float(spawn.get("z", -55.53)))
	add_child(player)

func _setup_hud() -> void:
	var layer := CanvasLayer.new()
	layer.name = "HUD"
	add_child(layer)
	var panel := PanelContainer.new()
	panel.position = Vector2(22, 20)
	panel.custom_minimum_size = Vector2(350, 96)
	layer.add_child(panel)
	var label := Label.new()
	label.text = "VLADIVOSTOK  ·  HIDDEN CITY\nWASD — движение   SHIFT — бег\nМышь — камера   ESC — курсор"
	label.add_theme_color_override("font_color", Color("#f0eee8"))
	label.add_theme_font_size_override("font_size", 15)
	panel.add_child(label)
