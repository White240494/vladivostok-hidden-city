extends VehicleBody3D

var camera_pivot: Node3D
var camera: Camera3D
var engine_audio: AudioStreamPlayer3D
var wheel_visuals: Array[MeshInstance3D] = []

func _ready() -> void:
	mass = 1180.0
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0.0, -0.42, 0.0)
	engine_force = 0.0
	brake = 0.0
	_build_vehicle()

func _build_vehicle() -> void:
	var chassis_shape := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(1.82, 0.62, 4.05)
	chassis_shape.shape = shape
	chassis_shape.position.y = 0.82
	add_child(chassis_shape)

	var paint := _material(Color("#354b59"), 0.28, 0.62)
	var glass := _material(Color("#172a35"), 0.12, 0.25)
	var trim := _material(Color("#202629"), 0.8, 0.12)
	var chrome := _material(Color("#aeb8b8"), 0.24, 0.72)
	var lamp := _material(Color("#f5e6bf"), 0.18, 0.2, Color("#f5dca0"))
	var tail := _material(Color("#9e3028"), 0.25, 0.25, Color("#a52b20"))

	_add_box("LowerBody", Vector3(0, 0.78, 0), Vector3(1.9, 0.48, 4.0), paint)
	_add_box("Hood", Vector3(0, 1.04, -1.35), Vector3(1.78, 0.22, 1.15), paint)
	_add_box("Trunk", Vector3(0, 1.02, 1.48), Vector3(1.78, 0.25, 0.82), paint)
	_add_box("Cabin", Vector3(0, 1.43, 0.02), Vector3(1.55, 0.88, 1.92), glass)
	_add_box("Roof", Vector3(0, 1.91, 0.02), Vector3(1.48, 0.12, 1.65), paint)
	_add_box("FrontBumper", Vector3(0, 0.57, -2.05), Vector3(1.94, 0.22, 0.16), chrome)
	_add_box("RearBumper", Vector3(0, 0.57, 2.05), Vector3(1.94, 0.22, 0.16), chrome)
	_add_box("FrontGrille", Vector3(0, 0.88, -2.02), Vector3(0.72, 0.25, 0.05), trim)
	_add_box("FrontPlate", Vector3(0, 0.58, -2.14), Vector3(0.52, 0.13, 0.035), chrome)
	_add_box("RearPlate", Vector3(0, 0.64, 2.14), Vector3(0.52, 0.13, 0.035), chrome)
	for side in [-1.0, 1.0]:
		_add_box("SideSkirt", Vector3(side * 0.94, 0.53, 0), Vector3(0.12, 0.2, 2.8), paint)
		_add_box("Mirror", Vector3(side * 0.91, 1.37, -0.72), Vector3(0.22, 0.16, 0.28), paint)
		_add_box("Headlight", Vector3(side * 0.68, 0.98, -2.04), Vector3(0.42, 0.2, 0.07), lamp)
		_add_box("TailLight", Vector3(side * 0.7, 0.96, 2.04), Vector3(0.35, 0.22, 0.07), tail)

	for axle in [-1.0, 1.0]:
		for side in [-1.0, 1.0]:
			var wheel := VehicleWheel3D.new()
			wheel.name = "Wheel_%s_%s" % [str(axle), str(side)]
			wheel.position = Vector3(side * 0.96, 0.48, axle * 1.36)
			wheel.wheel_radius = 0.37
			wheel.wheel_rest_length = 0.18
			wheel.suspension_travel = 0.22
			wheel.suspension_stiffness = 28.0
			wheel.damping_compression = 0.82
			wheel.damping_relaxation = 0.88
			wheel.wheel_friction_slip = 2.4
			wheel.use_as_traction = axle < 0.0
			wheel.use_as_steering = axle < 0.0
			add_child(wheel)
			var tyre := MeshInstance3D.new()
			var cylinder := CylinderMesh.new()
			cylinder.top_radius = 0.34
			cylinder.bottom_radius = 0.34
			cylinder.height = 0.24
			cylinder.radial_segments = 24
			tyre.mesh = cylinder
			tyre.rotation.z = PI / 2.0
			tyre.material_override = trim
			wheel.add_child(tyre)
			wheel_visuals.append(tyre)
			var rim := MeshInstance3D.new()
			var rim_mesh := CylinderMesh.new()
			rim_mesh.top_radius = 0.2
			rim_mesh.bottom_radius = 0.2
			rim_mesh.height = 0.255
			rim_mesh.radial_segments = 16
			rim.mesh = rim_mesh
			rim.rotation.z = PI / 2.0
			rim.material_override = chrome
			wheel.add_child(rim)

	camera_pivot = Node3D.new()
	camera_pivot.position = Vector3(0, 2.25, 0.8)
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

	engine_audio = AudioStreamPlayer3D.new()
	engine_audio.name = "EngineAudio"
	engine_audio.stream = _make_engine_loop()
	engine_audio.volume_db = -23.0
	engine_audio.max_distance = 45.0
	add_child(engine_audio)
	engine_audio.play()

func _physics_process(_delta: float) -> void:
	var throttle := Input.get_action_strength("move_forward") - Input.get_action_strength("move_back")
	var steer_input := Input.get_action_strength("move_left") - Input.get_action_strength("move_right")
	var speed_kmh := linear_velocity.length() * 3.6
	engine_force = throttle * (1750.0 if throttle >= 0.0 else 950.0)
	brake = 0.0
	if absf(throttle) < 0.05:
		engine_force = 0.0
		brake = 5.0
	if Input.is_key_pressed(KEY_SPACE):
		brake = 34.0
	steering = move_toward(steering, steer_input * 0.42, 1.9 * get_physics_process_delta_time())
	if speed_kmh > 105.0:
		engine_force *= 0.35
	if engine_audio:
		engine_audio.pitch_scale = 0.82 + minf(speed_kmh / 150.0, 0.65)

func _material(color: Color, roughness: float, metallic: float, emission: Color = Color.BLACK) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	if emission != Color.BLACK:
		material.emission_enabled = true
		material.emission = emission
	return material

func _add_box(node_name: String, at: Vector3, size: Vector3, material: Material) -> void:
	var mesh_instance := MeshInstance3D.new()
	mesh_instance.name = node_name
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh_instance.mesh = mesh
	mesh_instance.position = at
	mesh_instance.material_override = material
	add_child(mesh_instance)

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
