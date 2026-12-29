extends CharacterBody3D

const WALK_SPEED := 5.2
const RUN_SPEED := 8.4
const MOUSE_SENSITIVITY := 0.0022
const PITCH_MIN := deg_to_rad(-65.0)
const PITCH_MAX := deg_to_rad(35.0)

var camera_pivot: Node3D
var camera: Camera3D
var pitch := deg_to_rad(-12.0)
var animation_clock := 0.0
var left_leg: Node3D
var right_leg: Node3D
var left_arm: Node3D
var right_arm: Node3D
var torso: MeshInstance3D

func _ready() -> void:
	_build_body()
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _build_body() -> void:
	var collision := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.34
	capsule.height = 1.82
	collision.shape = capsule
	collision.position.y = 0.91
	add_child(collision)

	var jacket := _mat(Color("#283b49"), 0.86)
	var pants := _mat(Color("#20262b"), 0.92)
	var skin := _mat(Color("#c58f70"), 0.9)
	var shoes := _mat(Color("#171b1e"), 0.8)
	var shirt := _mat(Color("#a6a39a"), 0.9)

	torso = _capsule("Jacket", 0.32, 0.34, 0.82, jacket)
	torso.position = Vector3(0, 1.18, 0)
	_box("JacketFront", Vector3(0, 1.2, -0.17), Vector3(0.52, 0.48, 0.08), jacket)
	var neck := _capsule("Neck", 0.10, 0.12, 0.22, skin)
	neck.position = Vector3(0, 1.65, 0)
	var head := _capsule("Head", 0.20, 0.22, 0.42, skin)
	head.position = Vector3(0, 1.86, 0)
	var hair := _capsule("Hair", 0.21, 0.23, 0.44, _mat(Color("#282421"), 0.95))
	hair.position = Vector3(0, 2.03, 0.015)

	left_leg = _limb("LeftLeg", Vector3(-0.17, 0.79, 0), 0.15, 0.72, pants)
	right_leg = _limb("RightLeg", Vector3(0.17, 0.79, 0), 0.15, 0.72, pants)
	left_arm = _limb("LeftArm", Vector3(-0.39, 1.34, 0), 0.12, 0.62, jacket)
	right_arm = _limb("RightArm", Vector3(0.39, 1.34, 0), 0.12, 0.62, jacket)
	_box("LeftShoe", Vector3(-0.17, 0.12, -0.07), Vector3(0.28, 0.16, 0.43), shoes)
	_box("RightShoe", Vector3(0.17, 0.12, -0.07), Vector3(0.28, 0.16, 0.43), shoes)
	_box("ShirtCollar", Vector3(0, 1.56, -0.11), Vector3(0.24, 0.1, 0.08), shirt)

	camera_pivot = Node3D.new()
	camera_pivot.position.y = 1.58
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
	var speed := RUN_SPEED if Input.is_action_pressed("sprint") else WALK_SPEED
	if direction.length() > 0.01:
		velocity.x = direction.x * speed
		velocity.z = direction.z * speed
	else:
		velocity.x = move_toward(velocity.x, 0.0, WALK_SPEED * 5.0 * delta)
		velocity.z = move_toward(velocity.z, 0.0, WALK_SPEED * 5.0 * delta)
	move_and_slide()

	var horizontal_speed := Vector2(velocity.x, velocity.z).length()
	if horizontal_speed > 0.35:
		animation_clock += delta * (10.0 if speed == RUN_SPEED else 7.0)
		var swing := sin(animation_clock) * minf(horizontal_speed / RUN_SPEED, 1.0) * 0.62
		left_leg.rotation.x = swing
		right_leg.rotation.x = -swing
		left_arm.rotation.x = -swing * 0.72
		right_arm.rotation.x = swing * 0.72
	else:
		left_leg.rotation.x = move_toward(left_leg.rotation.x, 0.0, delta * 5.0)
		right_leg.rotation.x = move_toward(right_leg.rotation.x, 0.0, delta * 5.0)
		left_arm.rotation.x = move_toward(left_arm.rotation.x, 0.0, delta * 5.0)
		right_arm.rotation.x = move_toward(right_arm.rotation.x, 0.0, delta * 5.0)
	if torso:
		torso.position.y = 1.18 + (sin(animation_clock * 2.0) * 0.025 if horizontal_speed > 0.35 else 0.0)

func _mat(color: Color, roughness: float) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	return material

func _capsule(node_name: String, radius: float, _top_radius: float, height: float, material: Material) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	instance.name = node_name
	var mesh := CapsuleMesh.new()
	mesh.radius = radius
	mesh.height = height
	mesh.material = material
	instance.mesh = mesh
	add_child(instance)
	return instance

func _limb(node_name: String, at: Vector3, radius: float, height: float, material: Material) -> Node3D:
	var pivot := Node3D.new()
	pivot.name = node_name
	pivot.position = at
	add_child(pivot)
	var limb := MeshInstance3D.new()
	var mesh := CapsuleMesh.new()
	mesh.radius = radius
	mesh.height = height
	mesh.material = material
	limb.mesh = mesh
	limb.position.y = -height * 0.42
	pivot.add_child(limb)
	return pivot

func _box(node_name: String, at: Vector3, size: Vector3, material: Material) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	instance.name = node_name
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh.material = material
	instance.mesh = mesh
	instance.position = at
	add_child(instance)
	return instance
