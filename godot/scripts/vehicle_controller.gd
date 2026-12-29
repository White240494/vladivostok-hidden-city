extends VehicleBody3D

const VEHICLE_SCENE := "res://assets/vehicles/hot_hatch.glb"

var camera_pivot: Node3D
var camera: Camera3D
var engine_audio: AudioStreamPlayer3D
var vehicle_visual: Node3D
var animation_player: AnimationPlayer
var wheel_roll_clip := ""
var wheel_nodes: Array[Node3D] = []
var wheel_spin := 0.0

func _ready() -> void:
	mass = 1240.0
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0.0, -0.22, 0.0)
	_build_chassis_collision()
	_load_vehicle_model()
	_build_physics_wheels()
	_build_camera()
	_build_engine_audio()

func _build_chassis_collision() -> void:
	var chassis_shape := CollisionShape3D.new()
	chassis_shape.name = "VehicleChassisCollision"
	var shape := BoxShape3D.new()
	shape.size = Vector3(1.82, 0.58, 3.92)
	chassis_shape.shape = shape
	chassis_shape.position.y = -0.04
	add_child(chassis_shape)

func _load_vehicle_model() -> void:
	if not ResourceLoader.exists(VEHICLE_SCENE):
		push_error("Не найдена модель автомобиля: " + VEHICLE_SCENE)
		return
	var packed := load(VEHICLE_SCENE) as PackedScene
	if packed == null:
		push_error("Не удалось импортировать GLB автомобиля.")
		return
	vehicle_visual = packed.instantiate() as Node3D
	if vehicle_visual == null:
		push_error("GLB автомобиля не содержит корневой Node3D.")
		return
	vehicle_visual.name = "CC0_HotHatch_PBR"
	vehicle_visual.position = Vector3(0, 0.02, 0)
	vehicle_visual.rotation.y = PI
	add_child(vehicle_visual)
	animation_player = _find_animation_player(vehicle_visual)
	if animation_player:
		for clip_name in animation_player.get_animation_list():
			var lower := clip_name.to_lower().replace("_", "-")
			if lower.contains("wheel-roll") or lower.contains("wheel roll"):
				wheel_roll_clip = clip_name
		if not wheel_roll_clip.is_empty():
			var roll_animation := animation_player.get_animation(wheel_roll_clip)
			if roll_animation:
				roll_animation.loop_mode = Animation.LOOP_LINEAR
	_collect_wheel_nodes(vehicle_visual)

func _find_animation_player(node: Node) -> AnimationPlayer:
	if node is AnimationPlayer:
		return node as AnimationPlayer
	for child in node.get_children():
		var found := _find_animation_player(child)
		if found:
			return found
	return null

func _collect_wheel_nodes(node: Node) -> void:
	for child in node.get_children():
		var lower := str(child.name).to_lower()
		if child is Node3D and (lower.contains("wheel") or lower.contains("tyre") or lower.contains("tire")):
			wheel_nodes.append(child as Node3D)
		_collect_wheel_nodes(child)

func _build_physics_wheels() -> void:
	for axle in [-1.0, 1.0]:
		for side in [-1.0, 1.0]:
			var wheel := VehicleWheel3D.new()
			wheel.name = "PhysicsWheel_%s_%s" % [str(axle), str(side)]
			wheel.position = Vector3(side * 0.86, -0.36, axle * 1.36)
			wheel.wheel_radius = 0.35
			wheel.wheel_rest_length = 0.18
			wheel.suspension_travel = 0.22
			wheel.suspension_stiffness = 28.0
			wheel.damping_compression = 0.82
			wheel.damping_relaxation = 0.88
			wheel.wheel_friction_slip = 2.45
			wheel.use_as_traction = axle > 0.0
			wheel.use_as_steering = axle < 0.0
			add_child(wheel)

func _build_camera() -> void:
	camera_pivot = Node3D.new()
	camera_pivot.name = "VehicleCameraPivot"
	camera_pivot.position = Vector3(0, 2.2, 0.8)
	add_child(camera_pivot)
	var spring := SpringArm3D.new()
	spring.spring_length = 7.2
	spring.margin = 0.25
	camera_pivot.add_child(spring)
	camera = Camera3D.new()
	camera.fov = 72.0
	camera.current = false
	spring.add_child(camera)
	camera_pivot.rotation.x = deg_to_rad(-10.0)

func _build_engine_audio() -> void:
	engine_audio = AudioStreamPlayer3D.new()
	engine_audio.name = "EngineAudio"
	engine_audio.stream = _make_engine_loop()
	engine_audio.volume_db = -23.0
	engine_audio.max_distance = 45.0
	add_child(engine_audio)
	engine_audio.play()

func _physics_process(delta: float) -> void:
	var throttle := Input.get_action_strength("move_forward") - Input.get_action_strength("move_back")
	var steer_input := Input.get_action_strength("move_left") - Input.get_action_strength("move_right")
	var speed_kmh := linear_velocity.length() * 3.6
	engine_force = throttle * (1850.0 if throttle >= 0.0 else 1050.0)
	brake = 0.0
	if absf(throttle) < 0.05:
		engine_force = 0.0
		brake = 5.5
	if Input.is_key_pressed(KEY_SPACE):
		brake = 36.0
	steering = move_toward(steering, steer_input * 0.43, 2.0 * delta)
	if speed_kmh > 115.0:
		engine_force *= 0.32
	wheel_spin += linear_velocity.length() * delta / 0.35
	for wheel in wheel_nodes:
		var wheel_name := str(wheel.name).to_lower()
		if wheel_name.contains("front") or wheel_name.contains("fl") or wheel_name.contains("fr"):
			wheel.rotation.y = -steering
		if wheel_roll_clip.is_empty() and (wheel_name.contains("wheel") or wheel_name.contains("tyre") or wheel_name.contains("tire")):
			wheel.rotation.x = wheel_spin
	if animation_player and not wheel_roll_clip.is_empty():
		if speed_kmh > 0.5:
			if not animation_player.is_playing():
				animation_player.play(wheel_roll_clip)
			animation_player.speed_scale = clampf(speed_kmh / 24.0, 0.25, 3.0) * (-1.0 if throttle < -0.05 else 1.0)
		else:
			animation_player.pause()
	if engine_audio:
		engine_audio.pitch_scale = 0.82 + minf(speed_kmh / 150.0, 0.65)

func _make_engine_loop() -> AudioStreamWAV:
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = 11025
	stream.stereo = false
	var samples := 11025
	var bytes := PackedByteArray()
	bytes.resize(samples * 2)
	for i in range(samples):
		var t := float(i) / float(samples)
		var sample := int(sin(t * TAU * 58.0) * 2200.0 + sin(t * TAU * 116.0) * 900.0)
		bytes.encode_s16(i * 2, sample)
	stream.data = bytes
	stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
	stream.loop_begin = 0
	stream.loop_end = samples
	return stream
