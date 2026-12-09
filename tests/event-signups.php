<?php
// Isolated in-memory tests; no WordPress database is loaded.
define( 'ABSPATH', __DIR__ );
class WP_Error {
	public $code;
	public $message;
	public function __construct( $code, $message, $data = array() ) { $this->code = $code; $this->message = $message; }
	public function get_error_code() { return $this->code; }
	public function get_error_message() { return $this->message; }
}
class WP_REST_Request {
	private $params;
	public function __construct( $params ) { $this->params = $params; }
	public function get_param( $key ) { return $this->params[ $key ] ?? null; }
}
class WP_REST_Response {
	public $data;
	public function __construct( $data, $status = 200 ) { $this->data = $data; }
}
class FakeDB {
	public $prefix = 'wp_';
	public function prepare( $query, ...$args ) { return $query; }
	public function get_var( $query ) { return '1'; }
}
$wpdb = new FakeDB();
$posts = array();
$meta = array();
$users = array();
$current_user = 1;
$admin = true;
$next_id = 100;
function add_action( ...$args ) {}
function add_filter( ...$args ) {}
function register_deactivation_hook( ...$args ) {}
function absint( $value ) { return abs( (int) $value ); }
function is_wp_error( $value ) { return $value instanceof WP_Error; }
function current_user_can( $cap ) { global $admin; return $admin; }
function get_current_user_id() { global $current_user; return $current_user; }
function current_time( $format ) { return 'Ymd' === $format ? '20261209' : '2026-12-09 12:00:00'; }
function get_users( $args ) { global $users; return array_keys( $users ); }
function get_userdata( $id ) { global $users; return $users[ $id ] ?? false; }
function get_post( $id ) { global $posts; return $posts[ $id ] ?? null; }
function clean_post_cache( $id ) {}
function wp_cache_delete( ...$args ) {}
function get_post_meta( $id, $key, $single = true ) { global $meta; return $meta[ $id ][ $key ] ?? ''; }
function update_post_meta( $id, $key, $value ) { global $meta; $meta[ $id ][ $key ] = $value; return true; }
function update_field( $key, $value, $id ) { return update_post_meta( $id, $key, $value ); }
function wp_insert_post( $data, $error = false ) {
	global $posts, $next_id;
	$id = $next_id++;
	$posts[ $id ] = (object) array_merge( $data, array( 'ID' => $id ) );
	return $id;
}
function wp_update_post( $data, $error = false ) {
	global $posts;
	foreach ( $data as $key => $value ) { $posts[ $data['ID'] ]->$key = $value; }
	return $data['ID'];
}
function wp_delete_post( $id, $force = false ) { global $posts, $meta; unset( $posts[ $id ], $meta[ $id ] ); }
function get_posts( $args ) {
	global $posts, $meta;
	$ids = array();
	foreach ( $posts as $id => $post ) {
		if ( $post->post_type !== $args['post_type'] || $post->post_status !== $args['post_status'] ) { continue; }
		if ( isset( $args['meta_key'] ) && (string) ( $meta[ $id ][ $args['meta_key'] ] ?? '' ) !== (string) $args['meta_value'] ) { continue; }
		$ids[] = $id;
	}
	rsort( $ids );
	return isset( $args['fields'] ) && 'ids' === $args['fields']
		? $ids
		: array_map( static function ( $id ) use ( $posts ) { return $posts[ $id ]; }, $ids );
}
function rest_ensure_response( $data ) { return new WP_REST_Response( $data ); }
function get_the_title( $id ) { return "Meeting $id"; }
function sanitize_text_field( $value ) { return $value; }
function fenix_get_public_member_profile_data( $id ) {
	global $users;
	return array( 'id' => $id, 'name' => $users[ $id ]->display_name, 'acf' => array( 'company' => '', 'photo' => '' ) );
}
function check( $condition, $message ) {
	if ( ! $condition ) { throw new RuntimeException( $message ); }
}
require __DIR__ . '/../app/public/wp-content/mu-plugins/fenix-event-signups.php';

foreach ( array( 1, 2, 3, 4 ) as $id ) {
	$users[ $id ] = (object) array( 'ID' => $id, 'display_name' => "Member $id", 'user_email' => "member$id@example.test" );
}
$posts[10] = (object) array( 'ID' => 10, 'post_type' => 'event', 'post_status' => 'publish' );
$meta[10] = array( 'event_date' => '20270101', 'max_attendees' => 2 );
$posts[20] = (object) array( 'ID' => 20, 'post_type' => 'event', 'post_status' => 'publish' );
$meta[20] = array( 'event_date' => '20260101' );
$posts[30] = (object) array( 'ID' => 30, 'post_type' => 'event_signup', 'post_status' => 'publish' );
$meta[30] = array(
	'event_id' => 10, 'member_id' => 3, 'cancelled_at' => '2026-12-01',
	'fenix_guests' => array( array( 'id' => 'old-guest', 'name' => 'Old Guest', 'status' => 'active' ) ),
);
$meta[10]['fenix_event_absences'] = array( 4 => array( 'reported_at' => '2026-12-01' ) );

$pending = fenix_auto_signup_upcoming_events();
check( ! is_wp_error( $pending ), 'Automatic signup should succeed' );
check( fenix_current_member_signup( 10, 1 ) && fenix_current_member_signup( 10, 2 ), 'Members should be signed up within capacity' );
check( ! fenix_current_member_signup( 10, 3 ) && ! fenix_current_member_signup( 10, 4 ), 'Existing cancellation and absence must be preserved' );
check( ! fenix_event_signup_ids( 20 ), 'Past events must not be changed' );
check( get_post_meta( 10, '_fenix_active_count', true ) === 2, 'Automatic signups must update capacity count' );

$users[5] = (object) array( 'ID' => 5, 'display_name' => 'Member 5', 'user_email' => 'member5@example.test' );
$pending = fenix_auto_signup_upcoming_events();
check( $pending[10] === array( 5 ), 'A member who does not fit should be reported to admins' );
$meta[10]['max_attendees'] = 3;
$host_signup = fenix_current_member_signup( 10, 1 );
$meta[ $host_signup ]['fenix_guests'] = array( array( 'id' => 'guest-1', 'name' => 'Guest', 'status' => 'active' ) );
$meta[10]['_fenix_count_dirty'] = '1';
check( 3 === fenix_rebuild_active_counts( 10 ), 'Rebuild must count a guest' );
$cancel = fenix_delete_event_signup( new WP_REST_Request( array( 'id' => $host_signup ) ) );
check( ! is_wp_error( $cancel ), 'Member cancellation should succeed' );
check( 2 === fenix_rebuild_active_counts( 10 ), 'The guest must still count after host cancellation' );
$pending = fenix_auto_signup_upcoming_events();
check( $pending[10] === array( 5 ) && ! fenix_current_member_signup( 10, 5 )
	&& get_post_meta( 10, '_fenix_active_count', true ) < get_post_meta( 10, 'max_attendees', true ), 'A cancellation must not automatically fill the vacancy' );
$summary = fenix_get_event_signup_summary()->data;
check( count( $summary['attendees']->{10} ) === 2, 'The independent guest must remain in the active roster' );
check( count( $summary['cancelled']->{10} ) === 3, 'Old cancelled guests and both cancelled members must remain cancelled' );
check( $summary['breakdown']->{10} === array( 'members' => 1, 'guests' => 1 ), 'Roster breakdown must include independent guests' );

$rejoined = fenix_create_event_signup( new WP_REST_Request( array( 'event_id' => 10, 'member_id' => 1 ) ) );
check( ! is_wp_error( $rejoined ) && 3 === fenix_rebuild_active_counts( 10 ), 'Rejoining must not duplicate independent guests' );
$admin = false;
$current_user = 2;
$denied = fenix_remove_event_guest( new WP_REST_Request( array( 'id' => $host_signup, 'guest_id' => 'guest-1' ) ) );
check( is_wp_error( $denied ) && 'fenix_forbidden_signup' === $denied->get_error_code(), 'Other members must not remove guests' );
$admin = true;
$remove = fenix_remove_event_guest( new WP_REST_Request( array( 'id' => $host_signup, 'guest_id' => 'guest-1' ) ) );
check( ! is_wp_error( $remove ) && 2 === fenix_rebuild_active_counts( 10 ), 'Admin guest removal must update the count' );
$added = fenix_create_event_signup( new WP_REST_Request( array( 'event_id' => 10, 'member_id' => 5 ) ) );
check( ! is_wp_error( $added ) && fenix_current_member_signup( 10, 5 ), 'Admins can add an omitted member' );
check( empty( fenix_auto_signup_upcoming_events() ), 'Manually added members should no longer be reported as waiting' );
$admin = false;
$denied = fenix_create_event_signup( new WP_REST_Request( array( 'event_id' => 10, 'member_id' => 3 ) ) );
check( is_wp_error( $denied ) && 'fenix_forbidden_signup' === $denied->get_error_code(), 'Members must not sign up other members' );

$posts[40] = (object) array( 'ID' => 40, 'post_type' => 'event', 'post_status' => 'publish' );
$meta[40] = array( 'event_date' => '20270102', 'max_attendees' => 8 );
$meta[10]['max_attendees'] = 3;
$options = fenix_get_guest_registration_options();
check( ! is_wp_error( $options ) && count( $options->data ) === 1 && 40 === $options->data[0]['id'], 'A full meeting must not prevent guests seeing another available meeting' );
$saved_state = $meta[40]['_fenix_auto_signup_members'];
$meta[40]['_fenix_auto_signup_members'] = 'corrupt';
$error = fenix_auto_signup_upcoming_events();
check( is_wp_error( $error ) && 'fenix_auto_signup_invalid_state' === $error->get_error_code(), 'Invalid sync state must not silently re-enrol members' );
$meta[40]['_fenix_auto_signup_members'] = $saved_state;

$current_user = 3;
$absence = fenix_report_event_absence( new WP_REST_Request( array( 'event_id' => 10, 'substitute_name' => '  Extern Åsa  ' ) ) );
check( ! is_wp_error( $absence ) && $absence->data['substitute']['name'] === 'Extern Åsa', 'External substitute names should be saved and trimmed' );
$summary = fenix_get_event_signup_summary()->data;
check( $summary['myAbsences']->{10}['substitute']['name'] === 'Extern Åsa', 'Absence summaries should include the saved substitute name' );
$invalid = fenix_report_event_absence( new WP_REST_Request( array( 'event_id' => 10, 'substitute_name' => str_repeat( 'a', 201 ) ) ) );
check( is_wp_error( $invalid ) && 'fenix_invalid_substitute' === $invalid->get_error_code(), 'Overlong names must be rejected' );
check( $meta[10]['fenix_event_absences'][3]['substitute_name'] === 'Extern Åsa', 'Invalid names must not overwrite the saved absence' );
$meta[10]['fenix_event_absences'][4]['substitute_id'] = 2;
$summary = fenix_get_event_signup_summary()->data;
$legacy = array_values( array_filter( $summary['absences']->{10}, static function ( $row ) { return 4 === $row['id']; } ) );
check( $legacy[0]['substitute'] === array( 'id' => 2, 'name' => 'Member 2' ), 'Existing ID-based substitutes must remain readable' );
$legacy_save = fenix_report_event_absence( new WP_REST_Request( array( 'event_id' => 10, 'substitute_id' => 2 ) ) );
check( ! is_wp_error( $legacy_save ) && $legacy_save->data['substitute']['id'] === 2, 'Older clients may still submit substitute IDs' );
$cleared = fenix_report_event_absence( new WP_REST_Request( array( 'event_id' => 10, 'substitute_name' => '' ) ) );
check( ! is_wp_error( $cleared ) && array() === $cleared->data['substitute'], 'The substitute name is optional and can be cleared' );

echo "Event signup tests passed.\n";
