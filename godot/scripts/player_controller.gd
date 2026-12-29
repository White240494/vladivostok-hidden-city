extends CharacterBody3D

const WALK_SPEED := 4.8
const RUN_SPEED := 7.6
const MOUSE_SENSITIVITY := 0.0022
const PITCH_MIN := deg_to_rad(-65.0)
const PITCH_MAX := deg_to_rad(35.0)
const CHARACTER_SCENE := "res://assets/characters/player.glb"

var camera_pivot: Node3D
var camera: Camera3D
var pitch := deg_to_rad(-12.0)
var visual_root: Node3D
var animation_player: AnimationPlayer
var animation_map: Dictionary = {}
var active_animation := ""
var action_animation_time := 0.0

func _ready() -> void:
	_build_collision()
	_load_character()
	_build_camera()
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _build_collision() -> void:
	var collision := CollisionShape3D.new()
	collision.name = "HumanoidCapsule"
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.32
	capsule.height = 1.82
	collision.shape = capsule
	collision.position.y = 0.91
	add_child(collision)

func _load_character() -> void:
	if not ResourceLoader.exists(CHARACTER_SCENE):
		push_error("Не найдена игровая модель персонажа: " + CHARACTER_SCENE + ". Запустите сборку с подготовкой CC0-ассетов.")
		return
	var packed := load(CHARACTER_SCENE) as PackedScene
	if packed == null:
		push_error("Не удалось импортировать GLB персонажа.")
		return
	visual_root = packed.instantiate() as Node3D
	if visual_root == null:
		push_error("GLB персонажа не содержит корневой Node3D.")
		return
	visual_root.name = "PlayerCharacter_Animated"
	visual_root.position = Vector3.ZERO
	visual_root.rotation.y = PI
	add_child(visual_root)

	animation_player = _find_animation_player(visual_root)
	if animation_player == null:
		push_warning("В модели не найден AnimationPlayer. Проверьте импорт анимаций GLB.")
		return

	var names := animation_player.get_animation_list()
	animation_map["idle"] = _find_clip(names, ["idle", "standing"])
	animation_map["walk"] = _find_clip(names, ["walk", "walking"])
	animation_map["run"] = _find_clip(names, ["run", "running", "sprint"])
	animation_map["crouch"] = _find_clip(names, ["crouch", "sneak"])
	animation_map["pickup"] = _find_clip(names, ["pick", "pickup", "collect", "look", "wave"])
	for key in ["idle", "walk", "run"]:
		var clip_name := str(animation_map.get(key, ""))
		if not clip_name.is_empty():
			var clip := animation_player.get_animation(clip_name)
			if clip:
				clip.loop_mode = Animation.LOOP_LINEAR
	_play_character_animation("idle")

func _find_animation_player(node: Node) -> AnimationPlayer:
	if node is AnimationPlayer:
		return node as AnimationPlayer
	for child in node.get_children():
		var found := _find_animation_player(child)
		if found:
			return found
	return null

func _find_clip(names: PackedStringArray, keywords: Array[String]) -> String:
	for keyword in keywords:
		for clip_name in names:
			if clip_name.to_lower().contains(keyword):
				return clip_name
	return ""

func _play_character_animation(state: String) -> void:
	if animation_player == null:
		return
	var clip_name := str(animation_map.get(state, ""))
	if clip_name.is_empty() and state == "run":
		clip_name = str(animation_map.get("walk", ""))
	if clip_name.is_empty() and state == "pickup":
		clip_name = str(animation_map.get("idle", ""))
	if clip_name.is_empty() and state != "idle":
		clip_name = str(animation_map.get("idle", ""))
	if clip_name.is_empty():
		return
	animation_player.speed_scale = 1.5 if state == "run" else 1.0
	if clip_name == active_animation:
		return
	active_animation = clip_name
	animation_player.play(clip_name, 0.18)

func play_pickup_animation() -> void:
	var clip_name := str(animation_map.get("pickup", ""))
	if clip_name.is_empty() or animation_player == null:
		return
	_play_character_animation("pickup")
	var clip := animation_player.get_animation(clip_name)
	if clip:
		action_animation_time = clip.length

func _build_camera() -> void:
	camera_pivot = Node3D.new()
	camera_pivot.name = "CameraPivot"
	camera_pivot.position.y = 1.55
	add_child(camera_pivot)
	var spring := SpringArm3D.new()
	spring.spring_length = 4.8
	spring.margin = 0.2
	camera_pivot.add_child(spring)
	camera = Camera3D.new()
	camera.current = true
	camera.fov = 72.0
	spring.add_child(camera)
	camera_pivot.rotation.x = pitch

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		rotate_y(-event.relative.x * MOUSE_SENSITIVITY)
		pitch = clamp(pitch - event.relative.y * MOUSE_SENSITIVITY, PITCH_MIN, PITCH_MAX)
		camera_pivot.rotation.x = pitch
	elif event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y -= 9.8 * delta
	else:
		velocity.y = -0.15

	var input_dir := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var direction := (global_transform.basis * Vector3(input_dir.x, 0.0, input_dir.y)).normalized()
	var sprinting := Input.is_action_pressed("sprint")
	var target_speed := RUN_SPEED if sprinting else WALK_SPEED
	if direction.length() > 0.01:
		velocity.x = direction.x * target_speed
		velocity.z = direction.z * target_speed
	else:
		velocity.x = move_toward(velocity.x, 0.0, WALK_SPEED * 5.0 * delta)
		velocity.z = move_toward(velocity.z, 0.0, WALK_SPEED * 5.0 * delta)
	move_and_slide()

	var horizontal_speed := Vector2(velocity.x, velocity.z).length()
	if action_animation_time > 0.0:
		action_animation_time = maxf(action_animation_time - delta, 0.0)
	else:
		if horizontal_speed < 0.25:
			_play_character_animation("idle")
		elif sprinting:
			_play_character_animation("run")
		else:
			_play_character_animation("walk")
