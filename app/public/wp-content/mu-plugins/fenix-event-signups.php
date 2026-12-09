<?php
/**
 * Authenticated REST endpoints for member event signups.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'fenix/v1',
			'/event-signups',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => 'fenix_get_event_signup_summary',
					'permission_callback' => static function () {
						return is_user_logged_in() && current_user_can( 'read' );
					},
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => 'fenix_create_event_signup',
					'permission_callback' => static function () {
						return is_user_logged_in() && current_user_can( 'read' );
					},
					'args'                => array(
						'event_id' => array(
							'required'          => true,
							'type'              => 'integer',
							'validate_callback' => static function ( $value ) {
								return is_numeric( $value ) && (int) $value > 0 && (string) (int) $value === (string) $value;
							},
						),
						'member_id' => array(
							'required' => false,
							'type'     => 'integer',
						),
					),
				),
			)
		);

		register_rest_route(
			'fenix/v1',
			'/event-signups/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => 'fenix_delete_event_signup',
				'permission_callback' => static function () {
					return is_user_logged_in() && current_user_can( 'read' );
				},
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			'fenix/v1',
			'/event-absences',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'fenix_report_event_absence',
				'permission_callback' => static function () {
					return is_user_logged_in() && current_user_can( 'read' );
				},
				'args'                => array(
					'event_id'      => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
					'substitute_id' => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => 0,
						'sanitize_callback' => 'absint',
					),
					'substitute_name' => array(
						'required' => false,
						'type'     => 'string',
					),
				),
			)
		);

		register_rest_route(
			'fenix/v1',
			'/event-absences/(?P<event_id>\d+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => 'fenix_delete_event_absence',
				'permission_callback' => static function () {
					return is_user_logged_in() && current_user_can( 'read' );
				},
				'args'                => array(
					'event_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			'fenix/v1',
			'/event-signups/(?P<id>\d+)/guests',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'fenix_add_event_guest',
				'permission_callback' => static function () {
					return is_user_logged_in() && current_user_can( 'read' );
				},
				'args'                => array(
					'name'    => array( 'required' => true, 'type' => 'string' ),
					'email'   => array( 'required' => true, 'type' => 'string' ),
					'company' => array( 'required' => false, 'type' => 'string' ),
				),
			)
		);
		register_rest_route(
			'fenix/v1',
			'/event-signups/(?P<id>\d+)/guests/(?P<guest_id>[a-f0-9-]+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => 'fenix_remove_event_guest',
				'permission_callback' => static function () {
					return is_user_logged_in() && current_user_can( 'read' );
				},
			)
		);
		register_rest_route(
			'fenix/v1',
			'/guest-registration-options',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'fenix_get_guest_registration_options',
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route(
			'fenix/v1',
			'/guest-registrations',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'fenix_register_public_guest',
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			'fenix/v1',
			'/member-directory',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'fenix_get_member_directory_export',
				'permission_callback' => static function () {
					return is_user_logged_in() && current_user_can( 'read' );
				},
			)
		);
	}
);

add_filter( 'rest_pre_dispatch', 'fenix_restrict_event_signup_rest_api', 10, 3 );

function fenix_restrict_event_signup_rest_api( $result, $server, WP_REST_Request $request ) {
	if ( ! preg_match( '#^/wp/v2/event-signups(?:/|$)#', $request->get_route() ) ) {
		return $result;
	}

	if ( ! is_user_logged_in() ) {
		return new WP_Error(
			'fenix_private_event_signups',
			'Authentication is required to access event signups.',
			array( 'status' => 401 )
		);
	}

	if ( ! current_user_can( 'manage_options' ) ) {
		return new WP_Error(
			'fenix_forbidden_event_signups',
			'You are not allowed to access event signup records.',
			array( 'status' => 403 )
		);
	}

	return $result;
}

add_filter( 'rest_pre_dispatch', 'fenix_restrict_private_post_rest_api', 10, 3 );
add_filter( 'rest_pre_dispatch', 'fenix_restrict_event_rest_writes', 10, 3 );
add_filter( 'register_post_type_args', 'fenix_restrict_private_post_type_queries', 10, 2 );

function fenix_restrict_private_post_rest_api( $result, $server, WP_REST_Request $request ) {
	$private_routes = array(
		'/wp/v2/documents',
		'/wp/v2/seeking',
		'/wp/v2/tfa',
	);
	$route          = $request->get_route();
	$is_private     = false;

	foreach ( $private_routes as $private_route ) {
		if ( preg_match( '#^' . preg_quote( $private_route, '#' ) . '(?:/|$)#', $route ) ) {
			$is_private = true;
			break;
		}
	}

	if ( ! $is_private || is_user_logged_in() ) {
		return $result;
	}

	return new WP_Error(
		'fenix_private_portal_data',
		'Authentication is required to access this resource.',
		array( 'status' => 401 )
	);
}

function fenix_restrict_event_rest_writes( $result, $server, WP_REST_Request $request ) {
	if (
		! preg_match( '#^/wp/v2/event(?:/|$)#', $request->get_route() ) ||
		in_array( $request->get_method(), array( 'GET', 'HEAD', 'OPTIONS' ), true )
	) {
		return $result;
	}

	if ( ! is_user_logged_in() ) {
		return new WP_Error(
			'fenix_event_write_auth_required',
			'Authentication is required to modify events.',
			array( 'status' => 401 )
		);
	}

	if ( ! current_user_can( 'manage_options' ) ) {
		return new WP_Error(
			'fenix_forbidden_event_write',
			'You are not allowed to modify events.',
			array( 'status' => 403 )
		);
	}

	return $result;
}

function fenix_restrict_private_post_type_queries( $args, $post_type ) {
	if ( in_array( $post_type, array( 'document', 'event_signup', 'seeking', 'tfa' ), true ) ) {
		$args['publicly_queryable'] = false;
		$args['exclude_from_search'] = true;
		$args['has_archive']         = false;
	}

	return $args;
}

function fenix_get_event_signup_summary() {
	$sync = fenix_auto_signup_upcoming_events();
	if ( is_wp_error( $sync ) ) {
		return $sync;
	}
	$signup_ids = get_posts(
		array(
			'post_type'      => 'event_signup',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'orderby'        => array( 'date' => 'DESC', 'ID' => 'DESC' ),
		)
	);
	$counts     = array();
	$breakdown  = array();
	$mine       = array();
	$attendees  = array();
	$cancelled  = array();
	$seen       = array();
	$members    = array();
	$user_id    = get_current_user_id();

	foreach ( $signup_ids as $signup_id ) {
		$event_id  = absint( get_post_meta( $signup_id, 'event_id', true ) );
		$member_id = absint( get_post_meta( $signup_id, 'member_id', true ) );
		$cancelled_at = get_post_meta( $signup_id, 'cancelled_at', true );
		if ( ! $event_id || ! $member_id ) {
			continue;
		}

		if ( ! array_key_exists( $member_id, $members ) ) {
			$members[ $member_id ] = null;
			if ( get_userdata( $member_id ) ) {
				$profile               = fenix_get_public_member_profile_data( $member_id );
				$member                = get_userdata( $member_id );
				$members[ $member_id ] = array(
					'id'         => $profile['id'],
					'name'       => $profile['name'],
					'company'    => $profile['acf']['company'],
					'email'      => $member->user_email,
					'avatar_url' => $profile['acf']['photo'],
				);
			}
		}

		if ( ! $members[ $member_id ] ) {
			continue;
		}

		if ( ! $cancelled_at ) {
			if ( isset( $seen[ $event_id ][ $member_id ] ) ) {
				continue;
			}
			$seen[ $event_id ][ $member_id ] = true;
			if ( $member_id === $user_id ) {
				$mine[ $event_id ] = (int) $signup_id;
			}
			if ( ! isset( $breakdown[ $event_id ] ) ) {
				$breakdown[ $event_id ] = array( 'members' => 0, 'guests' => 0 );
			}
			++$breakdown[ $event_id ]['members'];
		}

		$cancelled_by = absint( get_post_meta( $signup_id, 'cancelled_by', true ) );
		$cancel_user  = $cancelled_by ? get_userdata( $cancelled_by ) : false;
		$details      = array(
			'signup_id'    => (int) $signup_id,
			'signup_date'  => get_post_meta( $signup_id, 'signup_date', true ),
			'cancelled_at' => $cancelled_at,
			'cancelled_by' => $cancel_user ? $cancel_user->display_name : '',
			'status'       => $cancelled_at ? 'cancelled' : 'active',
		);
		$member_row = array_merge( $members[ $member_id ], $details, array( 'type' => 'member' ) );
		$rows = array( $member_row );
		$independent_guests = $cancelled_at && get_post_meta( $signup_id, '_fenix_guests_independent', true );
		$guest_rows = array();
		foreach ( fenix_signup_guests( $signup_id ) as $guest ) {
			$guest_details = $details;
			if ( $independent_guests ) {
				$guest_details['cancelled_at'] = '';
				$guest_details['cancelled_by'] = '';
			}
			$guest_rows[] = array_merge(
				$guest_details,
				array(
					'id'           => $guest['id'],
					'name'         => $guest['name'],
					'email'        => isset( $guest['email'] ) && is_string( $guest['email'] ) ? $guest['email'] : '',
					'company'      => isset( $guest['company'] ) && is_string( $guest['company'] ) ? $guest['company'] : '',
					'industry'     => isset( $guest['industry'] ) && is_string( $guest['industry'] ) ? $guest['industry'] : '',
					'status'       => $guest['status'],
					'type'         => 'guest',
					'inviter_id'   => $member_id,
					'inviter_name' => $members[ $member_id ]['name'],
				)
			);
			if ( ( ! $cancelled_at || $independent_guests ) && 'active' === $guest['status'] ) {
				if ( ! isset( $breakdown[ $event_id ] ) ) {
					$breakdown[ $event_id ] = array( 'members' => 0, 'guests' => 0 );
				}
				++$breakdown[ $event_id ]['guests'];
			}
		}
		if ( $cancelled_at ) {
			$cancelled[ $event_id ] = array_merge( isset( $cancelled[ $event_id ] ) ? $cancelled[ $event_id ] : array(), $rows, $independent_guests ? array() : $guest_rows );
			if ( $independent_guests ) {
				$attendees[ $event_id ] = array_merge( isset( $attendees[ $event_id ] ) ? $attendees[ $event_id ] : array(), $guest_rows );
			}
		} else {
			$attendees[ $event_id ] = array_merge( isset( $attendees[ $event_id ] ) ? $attendees[ $event_id ] : array(), $rows, $guest_rows );
		}
		if ( isset( $breakdown[ $event_id ] ) ) {
			$counts[ $event_id ] = $breakdown[ $event_id ]['members'] + $breakdown[ $event_id ]['guests'];
		}
	}

	$absences   = array();
	$my_absences = array();
	foreach ( get_posts( array( 'post_type' => 'event', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids' ) ) as $event_id ) {
		$records = fenix_get_event_absences( (int) $event_id );
		if ( ! $records ) {
			continue;
		}
		foreach ( $records as $member_id => $record ) {
			$profile = get_userdata( (int) $member_id ) ? fenix_get_public_member_profile_data( (int) $member_id ) : null;
			if ( ! $profile ) {
				continue;
			}
			$row = array(
				'id'           => (int) $member_id,
				'name'         => $profile['name'],
				'company'      => $profile['acf']['company'],
				'reported_at'  => (string) ( $record['reported_at'] ?? '' ),
				'substitute'   => fenix_absence_substitute( $record ),
			);
			$absences[ (int) $event_id ][] = $row;
			if ( (int) $member_id === $user_id ) {
				$my_absences[ (int) $event_id ] = $row;
			}
		}
	}

	return rest_ensure_response(
		array(
			'counts'    => (object) $counts,
			'breakdown' => (object) $breakdown,
			'signupIds' => (object) $mine,
			'attendees' => (object) $attendees,
			'cancelled' => (object) $cancelled,
			'absences'  => (object) $absences,
			'myAbsences' => (object) $my_absences,
			'autoPending' => current_user_can( 'manage_options' ) ? (object) $sync : (object) array(),
		)
	);
}

function fenix_signup_guests( $signup_id ) {
	$guests = get_post_meta( $signup_id, 'fenix_guests', true );
	if ( ! is_array( $guests ) ) {
		return array();
	}
	$guests = array_filter(
		$guests,
		static function ( $guest ) {
			return is_array( $guest ) && isset( $guest['id'], $guest['name'] )
				&& is_scalar( $guest['id'] ) && is_scalar( $guest['name'] )
				&& '' !== trim( (string) $guest['id'] )
				&& '' !== trim( (string) $guest['name'] );
		}
	);
	return array_values(
		array_map(
			static function ( $guest ) {
				$status = isset( $guest['status'] ) && 'rejected' === $guest['status']
					? 'rejected'
					: 'active';
				return array_merge( $guest, array( 'status' => $status ) );
			},
			$guests
		)
	);
}

function fenix_counted_signup_guests( $signup_id ) {
	return array_filter(
		fenix_signup_guests( $signup_id ),
		static function ( $guest ) {
			return 'active' === $guest['status'];
		}
	);
}

function fenix_with_event_lock( $event_id, $callback ) {
	global $wpdb;
	$lock = 'fenix_event_' . md5( $wpdb->prefix . ':' . $event_id );
	$acquired = $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, %d)', $lock, 10 ) );
	if ( '1' !== (string) $acquired ) {
		return new WP_Error( 'fenix_event_busy', 'Could not lock the event. Please try again.', array( 'status' => 503 ) );
	}
	try {
		wp_cache_delete( $event_id, 'post_meta' );
		return $callback();
	} finally {
		$wpdb->get_var( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $lock ) );
	}
}

// Fix 4: keep rebuilds and mutations under the same per-event lock.
function fenix_event_signup_ids( $event_id ) {
	return get_posts(
		array(
			'post_type'      => 'event_signup',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'meta_key'       => 'event_id',
			'meta_value'     => $event_id,
			'orderby'        => array( 'date' => 'DESC', 'ID' => 'DESC' ),
			'cache_results'  => false,
		)
	);
}

function fenix_write_verified_meta( $id, $key, $value ) {
	update_post_meta( $id, $key, $value );
	wp_cache_delete( $id, 'post_meta' );
	return get_post_meta( $id, $key, true ) == $value;
}

function fenix_rebuild_active_count_locked( $event_id ) {
	$dirty = fenix_mark_count_dirty( $event_id );
	if ( is_wp_error( $dirty ) ) {
		return $dirty;
	}
	$count = 0;
	$seen  = array();
	foreach ( fenix_event_signup_ids( $event_id ) as $signup_id ) {
		wp_cache_delete( $signup_id, 'post_meta' );
		$member_id = absint( get_post_meta( $signup_id, 'member_id', true ) );
		if ( ! $member_id || ! get_userdata( $member_id ) ) {
			continue;
		}
		$cancelled = get_post_meta( $signup_id, 'cancelled_at', true );
		if ( ! $cancelled && ! isset( $seen[ $member_id ] ) ) {
			$seen[ $member_id ] = true;
			$count += 1 + count( fenix_counted_signup_guests( $signup_id ) );
		} elseif ( $cancelled && get_post_meta( $signup_id, '_fenix_guests_independent', true ) ) {
			$count += count( fenix_counted_signup_guests( $signup_id ) );
		}
	}
	if ( ! fenix_write_verified_meta( $event_id, '_fenix_active_count', $count )
		|| ! fenix_write_verified_meta( $event_id, '_fenix_count_dirty', '0' ) ) {
		return new WP_Error( 'fenix_count_save_failed', 'The event count could not be rebuilt.', array( 'status' => 500 ) );
	}
	return $count;
}

function fenix_rebuild_active_counts( int $event_id ) {
	if ( $event_id <= 0 ) {
		return new WP_Error( 'fenix_invalid_event', 'Invalid event ID.', array( 'status' => 400 ) );
	}
	return fenix_with_event_lock( $event_id, static function () use ( $event_id ) {
		$event = get_post( $event_id );
		if ( ! $event || 'event' !== $event->post_type ) {
			return new WP_Error( 'fenix_invalid_event', 'The event does not exist.', array( 'status' => 404 ) );
		}
		return fenix_rebuild_active_count_locked( $event_id );
	} );
}

function fenix_prepare_event_count( $event_id ) {
	$count = get_post_meta( $event_id, '_fenix_active_count', true );
	$dirty = get_post_meta( $event_id, '_fenix_count_dirty', true );
	if ( '' === $count || ! ctype_digit( (string) $count ) || '1' === (string) $dirty ) {
		return fenix_rebuild_active_count_locked( $event_id );
	}
	return (int) $count;
}

function fenix_mark_count_dirty( $event_id ) {
	if ( ! fenix_write_verified_meta( $event_id, '_fenix_count_dirty', '1' ) ) {
		return new WP_Error( 'fenix_count_save_failed', 'The event count could not be marked for recovery.', array( 'status' => 500 ) );
	}
	return true;
}

function fenix_finish_count_change( $event_id, $count ) {
	if ( $count < 0 || ! fenix_write_verified_meta( $event_id, '_fenix_active_count', $count )
		|| ! fenix_write_verified_meta( $event_id, '_fenix_count_dirty', '0' ) ) {
		return new WP_Error( 'fenix_count_save_failed', 'The signup changed, but the event count could not be updated; it will be rebuilt on the next change.', array( 'status' => 500 ) );
	}
	return true;
}

function fenix_rebuild_all_counts() {
	$ids = get_posts( array( 'post_type' => 'event_signup', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids' ) );
	$events = array();
	foreach ( $ids as $id ) {
		wp_cache_delete( $id, 'post_meta' );
		$event_id = absint( get_post_meta( $id, 'event_id', true ) );
		if ( $event_id ) {
			$events[ $event_id ] = true;
		}
	}

	foreach ( array_keys( $events ) as $event_id ) {
		$result = fenix_rebuild_active_counts( (int) $event_id );
		if ( is_wp_error( $result ) ) {
			error_log( sprintf( 'Fenix count rebuild failed for event %d: %s', $event_id, $result->get_error_message() ) );
		}
	}
}

function fenix_migrate_pending_event_guests() {
	if ( get_option( 'fenix_guest_auto_approval_v1' ) ) {
		return;
	}

	$affected_events = array();
	$signup_ids      = get_posts(
		array(
			'post_type'      => 'event_signup',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'fields'         => 'ids',
		)
	);

	foreach ( $signup_ids as $signup_id ) {
		$guests = get_post_meta( $signup_id, 'fenix_guests', true );
		if ( ! is_array( $guests ) ) {
			continue;
		}
		$changed = false;
		foreach ( $guests as &$guest ) {
			if ( is_array( $guest ) && isset( $guest['status'] ) && 'pending' === $guest['status'] ) {
				$guest['status'] = 'active';
				$changed         = true;
			}
		}
		unset( $guest );
		if ( ! $changed ) {
			continue;
		}
		if ( ! fenix_write_verified_meta( $signup_id, 'fenix_guests', array_values( $guests ) ) ) {
			error_log( sprintf( 'Fenix guest migration failed for signup %d.', $signup_id ) );
			return;
		}
		$event_id = absint( get_post_meta( $signup_id, 'event_id', true ) );
		if ( $event_id ) {
			$affected_events[ $event_id ] = true;
		}
	}

	foreach ( array_keys( $affected_events ) as $event_id ) {
		$result = fenix_rebuild_active_counts( (int) $event_id );
		if ( is_wp_error( $result ) ) {
			error_log( sprintf( 'Fenix guest migration count rebuild failed for event %d: %s', $event_id, $result->get_error_message() ) );
			return;
		}
	}
	if ( ! update_option( 'fenix_guest_auto_approval_v1', '1', false ) ) {
		error_log( 'Fenix guest migration completion could not be recorded.' );
	}
}

// Must-use plugins are not activated/deactivated; schedule while this file is loaded.
add_action( 'init', static function () {
	if ( ! wp_next_scheduled( 'fenix_rebuild_all_counts' ) ) {
		$result = wp_schedule_event( time(), 'weekly', 'fenix_rebuild_all_counts', array(), true );
		if ( is_wp_error( $result ) ) {
			error_log( 'Fenix count rebuild scheduling failed: ' . $result->get_error_message() );
		} elseif ( false === $result ) {
			error_log( 'Fenix count rebuild scheduling failed.' );
		}
	}
} );
add_action( 'fenix_rebuild_all_counts', 'fenix_rebuild_all_counts' );
add_action( 'init', 'fenix_migrate_pending_event_guests' );

add_action( 'init', static function () {
	if ( ! wp_next_scheduled( 'fenix_auto_signup_upcoming_events' ) ) {
		$result = wp_schedule_event( time(), 'hourly', 'fenix_auto_signup_upcoming_events', array(), true );
		if ( is_wp_error( $result ) || false === $result ) {
			error_log( 'Fenix automatic signup scheduling failed' . ( is_wp_error( $result ) ? ': ' . $result->get_error_message() : '.' ) );
		}
	}
} );
add_action( 'fenix_auto_signup_upcoming_events', static function () {
	$result = fenix_auto_signup_upcoming_events();
	if ( is_wp_error( $result ) ) {
		error_log( 'Fenix automatic signup failed: ' . $result->get_error_message() );
	}
} );

function fenix_auto_signup_upcoming_events() {
	$member_ids = array_map( 'intval', get_users( array( 'fields' => 'ID', 'orderby' => 'ID', 'order' => 'ASC' ) ) );
	$event_ids = get_posts( array( 'post_type' => 'event', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids' ) );
	$pending = array();
	foreach ( $event_ids as $event_id ) {
		$result = fenix_with_event_lock( (int) $event_id, static function () use ( $event_id, $member_ids ) {
			clean_post_cache( $event_id );
			$event = get_post( $event_id );
			$date = preg_replace( '/\D+/', '', (string) get_post_meta( $event_id, 'event_date', true ) );
			if ( ! $event || 'publish' !== $event->post_status || ! preg_match( '/^\d{8}$/', $date )
				|| ! checkdate( (int) substr( $date, 4, 2 ), (int) substr( $date, 6, 2 ), (int) substr( $date, 0, 4 ) )
				|| $date < current_time( 'Ymd' ) ) {
				return array();
			}
			$processed = get_post_meta( $event_id, '_fenix_auto_signup_members', true );
			if ( '' === $processed ) {
				$processed = array();
			} elseif ( ! is_array( $processed ) ) {
				return new WP_Error( 'fenix_auto_signup_invalid_state', 'Status för automatisk anmälan är ogiltig. Kontakta en administratör.', array( 'status' => 500 ) );
			}
			foreach ( $processed as $status ) {
				if ( ! in_array( $status, array( 'existing', 'signed', 'full' ), true ) ) {
					return new WP_Error( 'fenix_auto_signup_invalid_state', 'Status för automatisk anmälan är ogiltig. Kontakta en administratör.', array( 'status' => 500 ) );
				}
			}
			$existing = array();
			foreach ( fenix_event_signup_ids( $event_id ) as $signup_id ) {
				$existing[ absint( get_post_meta( $signup_id, 'member_id', true ) ) ] = true;
			}
			$absences = fenix_get_event_absences( (int) $event_id );
			foreach ( $member_ids as $member_id ) {
				if ( isset( $processed[ $member_id ] ) || ! get_userdata( $member_id ) ) {
					continue;
				}
				if ( isset( $existing[ $member_id ] ) || isset( $absences[ $member_id ] ) ) {
					$processed[ $member_id ] = 'existing';
				} else {
					$count = fenix_prepare_event_count( $event_id );
					if ( is_wp_error( $count ) ) {
						return $count;
					}
					$max = (int) get_post_meta( $event_id, 'max_attendees', true );
					if ( $max > 0 && $count >= $max ) {
						$processed[ $member_id ] = 'full';
					} else {
						$signup = fenix_create_member_signup_locked( (int) $event_id, $member_id );
						if ( is_wp_error( $signup ) ) {
							return $signup;
						}
						$processed[ $member_id ] = 'signed';
						$existing[ $member_id ] = true;
					}
				}
				if ( ! fenix_write_verified_meta( $event_id, '_fenix_auto_signup_members', $processed ) ) {
					return new WP_Error( 'fenix_auto_signup_save_failed', 'Automatisk anmälan kunde inte sparas.', array( 'status' => 500 ) );
				}
			}
			$waiting = array();
			foreach ( $member_ids as $member_id ) {
				if ( isset( $processed[ $member_id ] ) && 'full' === $processed[ $member_id ]
					&& ! isset( $existing[ $member_id ] ) && ! isset( $absences[ $member_id ] ) ) {
					$waiting[] = $member_id;
				}
			}
			return $waiting;
		} );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		if ( $result ) {
			$pending[ (int) $event_id ] = $result;
		}
	}
	return $pending;
}

function fenix_unschedule_count_rebuild() {
	$result = wp_clear_scheduled_hook( 'fenix_rebuild_all_counts', array(), true );
	if ( is_wp_error( $result ) ) {
		error_log( 'Fenix count rebuild unscheduling failed: ' . $result->get_error_message() );
	}
	return $result;
}

register_deactivation_hook( __FILE__, 'fenix_unschedule_count_rebuild' );

function fenix_event_capacity_error( $event_id ) {
	$max = (int) get_post_meta( $event_id, 'max_attendees', true );
	if ( $max <= 0 ) {
		return null;
	}
	$count = fenix_prepare_event_count( $event_id );
	if ( is_wp_error( $count ) ) {
		return $count;
	}
	if ( $count >= $max ) {
		return new WP_Error( 'fenix_event_full', 'Eventet är fullbokat.', array( 'status' => 409 ) );
	}
	return null;
}

function fenix_create_event_signup( WP_REST_Request $request ) {
	$raw_id = $request->get_param( 'event_id' );
	if ( ! is_numeric( $raw_id ) || (int) $raw_id <= 0 || (string) (int) $raw_id !== (string) $raw_id ) {
		return new WP_Error( 'fenix_invalid_event', 'Invalid event ID.', array( 'status' => 400 ) );
	}
	$event_id = (int) $raw_id;
	$member_id = $request->get_param( 'member_id' );
	if ( null === $member_id ) {
		$member_id = get_current_user_id();
	} elseif ( ! current_user_can( 'manage_options' ) ) {
		return new WP_Error( 'fenix_forbidden_signup', 'Du kan bara anmäla dig själv.', array( 'status' => 403 ) );
	} elseif ( ! is_numeric( $member_id ) || (int) $member_id <= 0 || ! get_userdata( (int) $member_id ) ) {
		return new WP_Error( 'fenix_invalid_member', 'Välj en giltig medlem.', array( 'status' => 400 ) );
	}
	$member_id = (int) $member_id;
	return fenix_with_event_lock( $event_id, static function () use ( $event_id, $member_id ) {
		return fenix_create_member_signup_locked( $event_id, $member_id );
	} );
}

function fenix_create_member_signup_locked( $event_id, $user_id ) {
	clean_post_cache( $event_id );
	$event = get_post( $event_id );
	if ( ! $event || 'event' !== $event->post_type || 'publish' !== $event->post_status ) {
		return new WP_Error( 'fenix_invalid_event', 'The selected event does not exist or is not available.', array( 'status' => 404 ) );
	}
	foreach ( fenix_event_signup_ids( $event_id ) as $id ) {
		wp_cache_delete( $id, 'post_meta' );
		if ( (int) get_post_meta( $id, 'member_id', true ) === $user_id && ! get_post_meta( $id, 'cancelled_at', true ) ) {
			return new WP_Error( 'fenix_duplicate_signup', 'You are already signed up for this event.', array( 'status' => 409 ) );
		}
	}
	$count = fenix_prepare_event_count( $event_id );
	if ( is_wp_error( $count ) ) {
		return $count;
	}
	$capacity_error = fenix_event_capacity_error( $event_id );
	if ( $capacity_error ) {
		return $capacity_error;
	}
	$absences = fenix_get_event_absences( $event_id );
	if ( isset( $absences[ $user_id ] ) ) {
		unset( $absences[ $user_id ] );
		if ( ! fenix_write_verified_meta( $event_id, 'fenix_event_absences', $absences ) ) {
			return new WP_Error( 'fenix_absence_clear_failed', 'Den tidigare frånvaron kunde inte tas bort.', array( 'status' => 500 ) );
		}
	}
	if ( ! function_exists( 'update_field' ) ) {
		return new WP_Error( 'fenix_acf_unavailable', 'Event signup fields are unavailable.', array( 'status' => 500 ) );
	}
	$dirty = fenix_mark_count_dirty( $event_id );
	if ( is_wp_error( $dirty ) ) {
		return $dirty;
	}
	$signup_id = wp_insert_post(
		array(
			'post_type'   => 'event_signup',
			'post_status' => 'draft',
			'post_title'  => sprintf( 'Signup for event %d', $event_id ),
			'post_author' => $user_id,
		),
		true
	);
	if ( is_wp_error( $signup_id ) ) {
		return $signup_id;
	}
	// Fix 2: read back every required field before publishing.
	$fields = array( 'member_id' => $user_id, 'event_id' => $event_id, 'signup_date' => current_time( 'mysql' ) );
	foreach ( $fields as $key => $value ) {
		update_field( $key, $value, $signup_id );
		wp_cache_delete( $signup_id, 'post_meta' );
		if ( (string) get_post_meta( $signup_id, $key, true ) !== (string) $value ) {
			wp_delete_post( $signup_id, true );
			return new WP_Error( 'fenix_signup_save_failed', sprintf( 'Could not save signup field %s.', $key ), array( 'status' => 500 ) );
		}
	}
	$published_id = wp_update_post(
		array( 'ID' => $signup_id, 'post_status' => 'publish' ),
		true
	);
	if ( is_wp_error( $published_id ) ) {
		wp_delete_post( $signup_id, true );
		return $published_id;
	}
	clean_post_cache( $signup_id );
	$published = get_post( $signup_id );
	if ( ! $published || 'publish' !== $published->post_status ) {
		wp_delete_post( $signup_id, true );
		return new WP_Error( 'fenix_signup_save_failed', 'The signup could not be published.', array( 'status' => 500 ) );
	}
	$result = fenix_finish_count_change( $event_id, $count + 1 );
	return is_wp_error( $result ) ? $result : new WP_REST_Response( array( 'id' => $signup_id ), 201 );
}

function fenix_delete_event_signup( WP_REST_Request $request ) {
	$signup = get_post( absint( $request->get_param( 'id' ) ) );

	if ( ! $signup || 'event_signup' !== $signup->post_type ) {
		return new WP_Error(
			'fenix_signup_not_found',
			'The signup does not exist.',
			array( 'status' => 404 )
		);
	}

	$event_id = absint( get_post_meta( $signup->ID, 'event_id', true ) );
	if ( ! $event_id ) {
		return new WP_Error( 'fenix_invalid_event', 'Invalid event ID.', array( 'status' => 400 ) );
	}
	return fenix_with_event_lock( $event_id, static function () use ( $signup, $event_id ) {
		// Fix 3: discard routing-time cache before any ownership or status decision.
		wp_cache_delete( $signup->ID, 'post_meta' );
		clean_post_cache( $signup->ID );
		$fresh = get_post( $signup->ID );
		if ( ! $fresh || 'event_signup' !== $fresh->post_type || 'publish' !== $fresh->post_status ) {
			return new WP_Error( 'fenix_signup_not_found', 'The signup does not exist.', array( 'status' => 404 ) );
		}
		if ( absint( get_post_meta( $fresh->ID, 'event_id', true ) ) !== $event_id ) {
			return new WP_Error( 'fenix_signup_changed', 'The signup event changed; retry.', array( 'status' => 409 ) );
		}
		$member_id = absint( get_post_meta( $fresh->ID, 'member_id', true ) );
		if ( ! $member_id ) {
			return new WP_Error( 'fenix_invalid_signup', 'The signup has no valid member.', array( 'status' => 400 ) );
		}
		if ( $member_id !== get_current_user_id() && ! current_user_can( 'manage_options' ) ) {
			return new WP_Error( 'fenix_forbidden_signup', 'You can only cancel your own signup.', array( 'status' => 403 ) );
		}
		if ( get_post_meta( $fresh->ID, 'cancelled_at', true ) ) {
			return new WP_Error( 'fenix_signup_cancelled', 'The signup is already cancelled.', array( 'status' => 409 ) );
		}
		$count = fenix_prepare_event_count( $event_id );
		if ( is_wp_error( $count ) ) {
			return $count;
		}
		$matching = array();
		foreach ( fenix_event_signup_ids( $event_id ) as $id ) {
			wp_cache_delete( $id, 'post_meta' );
			if ( absint( get_post_meta( $id, 'member_id', true ) ) === $member_id && ! get_post_meta( $id, 'cancelled_at', true ) ) {
				$matching[] = $id;
			}
		}
		if ( ! $matching ) {
			return new WP_Error( 'fenix_signup_not_found', 'The active signup does not exist.', array( 'status' => 404 ) );
		}
		$removed = get_userdata( $member_id ) ? 1 : 0;
		$dirty = fenix_mark_count_dirty( $event_id );
		if ( is_wp_error( $dirty ) ) {
			return $dirty;
		}
		// Fix 5: published posts use cancelled_at as their cancellation status.
		foreach ( $matching as $index => $id ) {
			if ( ( 0 === $index && ! fenix_write_verified_meta( $id, '_fenix_guests_independent', '1' ) )
				|| ! fenix_write_verified_meta( $id, 'cancelled_by', get_current_user_id() )
				|| ! fenix_write_verified_meta( $id, 'cancelled_at', current_time( 'mysql' ) ) ) {
				return new WP_Error( 'fenix_signup_cancel_failed', 'Cancellation was only partially saved; the count will be rebuilt on the next change.', array( 'status' => 500 ) );
			}
		}
		$result = fenix_finish_count_change( $event_id, $count - $removed );
		return is_wp_error( $result ) ? $result : new WP_REST_Response( array( 'cancelled' => true ) );
	} );
}

function fenix_owned_active_signup( $signup_id ) {
	$signup = get_post( $signup_id );
	if ( ! $signup || 'event_signup' !== $signup->post_type || 'publish' !== $signup->post_status ) {
		return new WP_Error( 'fenix_signup_not_found', 'The signup does not exist.', array( 'status' => 404 ) );
	}
	if ( (int) get_post_meta( $signup_id, 'member_id', true ) !== get_current_user_id() ) {
		return new WP_Error( 'fenix_forbidden_signup', 'You can only manage your own guests.', array( 'status' => 403 ) );
	}
	if ( get_post_meta( $signup_id, 'cancelled_at', true ) ) {
		return new WP_Error( 'fenix_signup_cancelled', 'Sign up before managing guests.', array( 'status' => 409 ) );
	}
	return $signup;
}

function fenix_current_member_signup( $event_id, $member_id ) {
	foreach ( fenix_event_signup_ids( $event_id ) as $id ) {
		wp_cache_delete( $id, 'post_meta' );
		if ( absint( get_post_meta( $id, 'member_id', true ) ) === $member_id && ! get_post_meta( $id, 'cancelled_at', true ) ) {
			return (int) $id;
		}
	}
	return 0;
}

function fenix_get_event_absences( int $event_id ) {
	$absences = get_post_meta( $event_id, 'fenix_event_absences', true );
	if ( ! is_array( $absences ) ) {
		return array();
	}
	return array_filter(
		$absences,
		static function ( $record, $member_id ) {
			return absint( $member_id ) > 0 && is_array( $record );
		},
		ARRAY_FILTER_USE_BOTH
	);
}

function fenix_absence_substitute( array $record ) {
	if ( isset( $record['substitute_name'] ) && is_string( $record['substitute_name'] ) ) {
		return '' !== $record['substitute_name'] ? array( 'name' => $record['substitute_name'] ) : array();
	}
	$substitute_id = absint( $record['substitute_id'] ?? 0 );
	if ( $substitute_id && get_userdata( $substitute_id ) ) {
		$profile = fenix_get_public_member_profile_data( $substitute_id );
		return array( 'id' => $substitute_id, 'name' => $profile['name'] );
	}
	return array();
}

function fenix_validate_absence_event( $event_id ) {
	$event = get_post( $event_id );
	if ( ! $event || 'event' !== $event->post_type || 'publish' !== $event->post_status ) {
		return new WP_Error( 'fenix_invalid_event', 'Det valda eventet finns inte.', array( 'status' => 404 ) );
	}
	$date = preg_replace( '/\D+/', '', (string) get_post_meta( $event_id, 'event_date', true ) );
	if ( 8 === strlen( $date ) && $date < current_time( 'Ymd' ) ) {
		return new WP_Error( 'fenix_event_past', 'Frånvaro kan bara rapporteras för kommande event.', array( 'status' => 409 ) );
	}
	return $event;
}

function fenix_report_event_absence( WP_REST_Request $request ) {
	$event_id     = absint( $request->get_param( 'event_id' ) );
	$substitute_id = absint( $request->get_param( 'substitute_id' ) );
	$substitute_name = $request->get_param( 'substitute_name' );
	$event = fenix_validate_absence_event( $event_id );
	if ( is_wp_error( $event ) ) {
		return $event;
	}
	$member_id = get_current_user_id();
	if ( null !== $substitute_name && ( ! is_string( $substitute_name ) || $substitute_id ) ) {
		return new WP_Error( 'fenix_invalid_substitute', 'Ange ett giltigt namn på ersättaren.', array( 'status' => 400 ) );
	}
	if ( null !== $substitute_name ) {
		$length = preg_match_all( '/[\s\S]/u', $substitute_name );
		if ( false === $length || $length > 200 ) {
			return new WP_Error( 'fenix_invalid_substitute', 'Ersättaren får innehålla högst 200 tecken.', array( 'status' => 400 ) );
		}
		$raw_name = trim( $substitute_name );
		$substitute_name = trim( sanitize_text_field( $raw_name ) );
		if ( '' !== $raw_name && '' === $substitute_name ) {
			return new WP_Error( 'fenix_invalid_substitute', 'Ange ett giltigt namn på ersättaren.', array( 'status' => 400 ) );
		}
	} elseif ( $substitute_id && ( $substitute_id === $member_id || ! get_userdata( $substitute_id ) ) ) {
		return new WP_Error( 'fenix_invalid_substitute', 'Välj en giltig ersättare.', array( 'status' => 400 ) );
	}
	if ( fenix_current_member_signup( $event_id, $member_id ) ) {
		return new WP_Error( 'fenix_signed_up', 'Avboka din anmälan innan du rapporterar frånvaro.', array( 'status' => 409 ) );
	}

	return fenix_with_event_lock(
		$event_id,
		static function () use ( $event_id, $member_id, $substitute_id, $substitute_name ) {
			wp_cache_delete( $event_id, 'post_meta' );
			if ( fenix_current_member_signup( $event_id, $member_id ) ) {
				return new WP_Error( 'fenix_signed_up', 'Avboka din anmälan innan du rapporterar frånvaro.', array( 'status' => 409 ) );
			}
			$absences = fenix_get_event_absences( $event_id );
			$absences[ $member_id ] = array(
				'reported_at'   => current_time( 'mysql' ),
			);
			if ( null !== $substitute_name ) {
				$absences[ $member_id ]['substitute_name'] = $substitute_name;
			} else {
				$absences[ $member_id ]['substitute_id'] = $substitute_id;
			}
			if ( ! fenix_write_verified_meta( $event_id, 'fenix_event_absences', $absences ) ) {
				return new WP_Error( 'fenix_absence_save_failed', 'Frånvaron kunde inte sparas.', array( 'status' => 500 ) );
			}
			return new WP_REST_Response(
				array(
					'id'          => $member_id,
					'substitute'  => fenix_absence_substitute( $absences[ $member_id ] ),
					'reported_at' => $absences[ $member_id ]['reported_at'],
				),
				200
			);
		}
	);
}

function fenix_delete_event_absence( WP_REST_Request $request ) {
	$event_id = absint( $request->get_param( 'event_id' ) );
	$event = fenix_validate_absence_event( $event_id );
	if ( is_wp_error( $event ) ) {
		return $event;
	}
	$member_id = get_current_user_id();
	return fenix_with_event_lock(
		$event_id,
		static function () use ( $event_id, $member_id ) {
			wp_cache_delete( $event_id, 'post_meta' );
			$absences = fenix_get_event_absences( $event_id );
			unset( $absences[ $member_id ] );
			if ( ! fenix_write_verified_meta( $event_id, 'fenix_event_absences', $absences ) ) {
				return new WP_Error( 'fenix_absence_delete_failed', 'Frånvaron kunde inte tas bort.', array( 'status' => 500 ) );
			}
			return new WP_REST_Response( array( 'deleted' => true ), 200 );
		}
	);
}

function fenix_add_event_guest( WP_REST_Request $request ) {
	$signup_id = absint( $request->get_param( 'id' ) );
	$raw_name = $request->get_param( 'name' );
	if ( ! is_string( $raw_name ) || '' === trim( $raw_name ) ) {
		return new WP_Error( 'fenix_invalid_guest', 'Ange ett giltigt gästnamn (max 200 byte).', array( 'status' => 400 ) );
	}
	$name = trim( sanitize_text_field( $raw_name ) );
	if ( '' === $name || strlen( $name ) > 200 ) {
		return new WP_Error( 'fenix_invalid_guest', 'Ange ett giltigt gästnamn (max 200 byte).', array( 'status' => 400 ) );
	}
	$raw_email = $request->get_param( 'email' );
	if ( ! is_string( $raw_email ) ) {
		return new WP_Error( 'fenix_invalid_guest_email', 'Ange en giltig e-postadress för gästen.', array( 'status' => 400 ) );
	}
	$email = trim( $raw_email );
	if ( strlen( $email ) > 254 || ! is_email( $email ) || sanitize_email( $email ) !== $email ) {
		return new WP_Error( 'fenix_invalid_guest_email', 'Ange en giltig e-postadress för gästen.', array( 'status' => 400 ) );
	}
	$raw_company = $request->get_param( 'company' );
	if ( null !== $raw_company && ! is_string( $raw_company ) ) {
		return new WP_Error( 'fenix_invalid_guest_company', 'Ange ett giltigt företag (max 200 byte).', array( 'status' => 400 ) );
	}
	$company = null === $raw_company ? '' : trim( sanitize_text_field( $raw_company ) );
	if ( strlen( $company ) > 200 ) {
		return new WP_Error( 'fenix_invalid_guest_company', 'Ange ett giltigt företag (max 200 byte).', array( 'status' => 400 ) );
	}
	$event_id = absint( get_post_meta( $signup_id, 'event_id', true ) );
	if ( ! $event_id ) {
		return new WP_Error( 'fenix_signup_not_found', 'The signup does not exist.', array( 'status' => 404 ) );
	}
	return fenix_with_event_lock( $event_id, static function () use ( $signup_id, $event_id, $name, $email, $company ) {
		wp_cache_delete( $signup_id, 'post_meta' );
		clean_post_cache( $signup_id );
		clean_post_cache( $event_id );
		$signup = fenix_owned_active_signup( $signup_id );
		if ( is_wp_error( $signup ) ) {
			return $signup;
		}
		if ( absint( get_post_meta( $signup_id, 'event_id', true ) ) !== $event_id ) {
			return new WP_Error( 'fenix_signup_changed', 'The signup event changed; retry.', array( 'status' => 409 ) );
		}
		$event = get_post( $event_id );
		if ( ! $event || 'event' !== $event->post_type || 'publish' !== $event->post_status ) {
			return new WP_Error( 'fenix_invalid_event', 'The event is not available.', array( 'status' => 404 ) );
		}
		if ( fenix_current_member_signup( $event_id, get_current_user_id() ) !== $signup_id ) {
			return new WP_Error( 'fenix_duplicate_signup', 'Use your current signup to manage guests.', array( 'status' => 409 ) );
		}
		$guests = fenix_signup_guests( $signup_id );
		foreach ( $guests as $guest ) {
			if ( preg_match( '/\A' . preg_quote( $name, '/' ) . '\z/iu', $guest['name'] ) ) {
				return new WP_Error( 'fenix_duplicate_guest', 'Gästen finns redan i din anmälan.', array( 'status' => 409 ) );
			}
		}
		$count = fenix_prepare_event_count( $event_id );
		if ( is_wp_error( $count ) ) {
			return $count;
		}
		$capacity_error = fenix_event_capacity_error( $event_id );
		if ( $capacity_error ) {
			return $capacity_error;
		}
		$dirty = fenix_mark_count_dirty( $event_id );
		if ( is_wp_error( $dirty ) ) {
			return $dirty;
		}
		$guest = array(
			'id'         => wp_generate_uuid4(),
			'name'       => $name,
			'email'      => $email,
			'company'    => $company,
			'status'     => 'active',
			'created_at' => current_time( 'mysql' ),
		);
		$guests[] = $guest;
		if ( ! update_post_meta( $signup_id, 'fenix_guests', $guests ) ) {
			return new WP_Error( 'fenix_guest_save_failed', 'The guest could not be saved.', array( 'status' => 500 ) );
		}
		$result = fenix_finish_count_change( $event_id, $count + 1 );
		return is_wp_error( $result ) ? $result : new WP_REST_Response( $guest, 201 );
	} );
}

function fenix_get_guest_registration_options() {
	$sync = fenix_auto_signup_upcoming_events();
	if ( is_wp_error( $sync ) ) {
		return $sync;
	}
	$today  = current_time( 'Ymd' );
	$events = get_posts(
		array(
			'post_type'      => 'event',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'orderby'        => 'date',
			'order'          => 'ASC',
		)
	);
	$options = array();

	foreach ( $events as $event ) {
		$event_id   = (int) $event->ID;
		$event_date = preg_replace( '/\D+/', '', (string) get_post_meta( $event_id, 'event_date', true ) );
		if ( ! preg_match( '/^\d{8}$/', $event_date ) || $event_date < $today ) {
			continue;
		}

		$capacity_error = fenix_with_event_lock( $event_id, static function () use ( $event_id ) {
			return fenix_event_capacity_error( $event_id );
		} );
		if ( is_wp_error( $capacity_error ) && 'fenix_event_full' === $capacity_error->get_error_code() ) {
			continue;
		}
		if ( is_wp_error( $capacity_error ) ) {
			return $capacity_error;
		}

		$hosts = array();
		foreach ( fenix_event_signup_ids( $event_id ) as $signup_id ) {
			if ( get_post_meta( $signup_id, 'cancelled_at', true ) ) {
				continue;
			}
			$member_id = absint( get_post_meta( $signup_id, 'member_id', true ) );
			$member    = $member_id ? get_userdata( $member_id ) : false;
			if ( ! $member ) {
				continue;
			}
			$profile = fenix_get_public_member_profile_data( $member_id );
			$hosts[ $member_id ] = array(
				'id'      => $member_id,
				'name'    => $profile['name'],
				'company' => $profile['acf']['company'],
			);
		}
		if ( ! $hosts ) {
			continue;
		}
		usort(
			$hosts,
			static function ( $left, $right ) {
				return strcasecmp( $left['name'], $right['name'] );
			}
		);

		$options[] = array(
			'id'       => $event_id,
			'title'    => get_the_title( $event_id ),
			'date'     => $event_date,
			'time'     => sanitize_text_field( (string) get_post_meta( $event_id, 'event_time', true ) ),
			'location' => sanitize_text_field( (string) get_post_meta( $event_id, 'location', true ) ),
			'hosts'    => array_values( $hosts ),
		);
	}

	usort(
		$options,
		static function ( $left, $right ) {
			return strcmp( $left['date'], $right['date'] );
		}
	);
	return rest_ensure_response( $options );
}

function fenix_guest_registration_text( $data, $field, $label, $limit, $required = true ) {
	if ( ! array_key_exists( $field, $data ) && ! $required ) {
		return '';
	}
	if ( ! isset( $data[ $field ] ) || ! is_string( $data[ $field ] ) ) {
		return new WP_Error( 'fenix_guest_registration_field', sprintf( 'Ange %s.', $label ), array( 'status' => 400 ) );
	}
	$value      = trim( sanitize_text_field( $data[ $field ] ) );
	$characters = preg_match_all( '/[\s\S]/u', $value );
	if ( ( $required && '' === $value ) || false === $characters || $characters > $limit ) {
		return new WP_Error( 'fenix_guest_registration_field', sprintf( 'Kontrollera fältet %s.', $label ), array( 'status' => 400 ) );
	}
	return $value;
}

function fenix_register_public_guest( WP_REST_Request $request ) {
	if ( strlen( $request->get_body() ) > 8192 ) {
		return new WP_Error( 'fenix_guest_registration_too_large', 'Anmälan är för stor.', array( 'status' => 413 ) );
	}
	$data = $request->get_json_params();
	if ( ! is_array( $data ) ) {
		return new WP_Error( 'fenix_guest_registration_invalid', 'Kontrollera formuläret och försök igen.', array( 'status' => 400 ) );
	}

	$raw_event_id  = isset( $data['event_id'] ) ? $data['event_id'] : null;
	$raw_inviter_id = isset( $data['inviter_id'] ) ? $data['inviter_id'] : null;
	if ( ! is_numeric( $raw_event_id ) || (int) $raw_event_id <= 0 || (string) (int) $raw_event_id !== (string) $raw_event_id
		|| ! is_numeric( $raw_inviter_id ) || (int) $raw_inviter_id <= 0 || (string) (int) $raw_inviter_id !== (string) $raw_inviter_id ) {
		return new WP_Error( 'fenix_guest_registration_selection', 'Välj ett möte och vem som bjudit in dig.', array( 'status' => 400 ) );
	}
	if ( ! isset( $data['consent'] ) || true !== $data['consent'] ) {
		return new WP_Error( 'fenix_guest_registration_consent', 'Du måste godkänna behandlingen av dina personuppgifter.', array( 'status' => 400 ) );
	}

	$name = fenix_guest_registration_text( $data, 'name', 'ditt namn', 200 );
	if ( is_wp_error( $name ) ) {
		return $name;
	}
	$company = fenix_guest_registration_text( $data, 'company', 'företag', 200, false );
	if ( is_wp_error( $company ) ) {
		return $company;
	}
	$phone = fenix_guest_registration_text( $data, 'phone', 'telefonnummer', 64 );
	if ( is_wp_error( $phone ) ) {
		return $phone;
	}
	$industry = fenix_guest_registration_text( $data, 'industry', 'bransch/expertområde', 200 );
	if ( is_wp_error( $industry ) ) {
		return $industry;
	}
	if ( ! isset( $data['email'] ) || ! is_string( $data['email'] ) ) {
		return new WP_Error( 'fenix_guest_registration_email', 'Ange en giltig e-postadress.', array( 'status' => 400 ) );
	}
	$email = trim( $data['email'] );
	if ( strlen( $email ) > 254 || ! is_email( $email ) || sanitize_email( $email ) !== $email ) {
		return new WP_Error( 'fenix_guest_registration_email', 'Ange en giltig e-postadress.', array( 'status' => 400 ) );
	}

	$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
	if ( '' === $ip ) {
		return new WP_Error( 'fenix_guest_registration_unavailable', 'Anmälan kunde inte skickas. Försök igen senare.', array( 'status' => 503 ) );
	}
	$rate_key = 'fenix_guest_rate_' . hash_hmac( 'sha256', $ip, wp_salt( 'nonce' ) );
	$count    = (int) get_transient( $rate_key );
	if ( $count >= 5 ) {
		return new WP_Error( 'fenix_guest_registration_rate', 'För många försök. Försök igen senare.', array( 'status' => 429 ) );
	}
	if ( ! set_transient( $rate_key, $count + 1, HOUR_IN_SECONDS ) ) {
		return new WP_Error( 'fenix_guest_registration_rate_unavailable', 'Anmälan kunde inte skickas. Försök igen senare.', array( 'status' => 503 ) );
	}

	$sync = fenix_auto_signup_upcoming_events();
	if ( is_wp_error( $sync ) ) {
		return $sync;
	}
	$event_id  = (int) $raw_event_id;
	$inviter_id = (int) $raw_inviter_id;
	$result    = fenix_with_event_lock( $event_id, static function () use ( $event_id, $inviter_id, $name, $company, $email, $phone, $industry ) {
		clean_post_cache( $event_id );
		$event = get_post( $event_id );
		if ( ! $event || 'event' !== $event->post_type || 'publish' !== $event->post_status ) {
			return new WP_Error( 'fenix_guest_registration_event', 'Mötet är inte längre tillgängligt.', array( 'status' => 404 ) );
		}
		$event_date = preg_replace( '/\D+/', '', (string) get_post_meta( $event_id, 'event_date', true ) );
		if ( ! preg_match( '/^\d{8}$/', $event_date ) || $event_date < current_time( 'Ymd' ) ) {
			return new WP_Error( 'fenix_guest_registration_event', 'Mötet har redan varit eller saknar ett giltigt datum.', array( 'status' => 409 ) );
		}

		$signup_id = fenix_current_member_signup( $event_id, $inviter_id );
		if ( ! $signup_id ) {
			return new WP_Error( 'fenix_guest_registration_host', 'Den som bjudit in dig behöver först vara anmäld till mötet.', array( 'status' => 409 ) );
		}
		$host = get_userdata( $inviter_id );
		if ( ! $host || ! is_email( $host->user_email ) ) {
			return new WP_Error( 'fenix_guest_registration_host', 'Den valda värdens kontaktuppgifter är inte tillgängliga.', array( 'status' => 409 ) );
		}

		foreach ( fenix_event_signup_ids( $event_id ) as $event_signup_id ) {
			if ( get_post_meta( $event_signup_id, 'cancelled_at', true ) && ! get_post_meta( $event_signup_id, '_fenix_guests_independent', true ) ) {
				continue;
			}
			foreach ( fenix_signup_guests( $event_signup_id ) as $existing_guest ) {
				if ( isset( $existing_guest['email'] ) && strtolower( (string) $existing_guest['email'] ) === strtolower( $email ) ) {
					return new WP_Error( 'fenix_guest_registration_duplicate', 'Den här e-postadressen är redan anmäld till mötet.', array( 'status' => 409 ) );
				}
			}
		}

		$count = fenix_prepare_event_count( $event_id );
		if ( is_wp_error( $count ) ) {
			return $count;
		}
		$capacity_error = fenix_event_capacity_error( $event_id );
		if ( $capacity_error ) {
			return $capacity_error;
		}

		$guests = fenix_signup_guests( $signup_id );
		$guest  = array(
			'id'              => wp_generate_uuid4(),
			'name'            => $name,
			'email'           => $email,
			'company'         => $company,
			'phone'           => $phone,
			'industry'        => $industry,
			'status'          => 'active',
			'created_at'      => current_time( 'mysql' ),
			'consent_at'      => gmdate( 'c' ),
			'consent_version' => 'guest-registration-2026-11',
		);
		$guests[] = $guest;
		$dirty = fenix_mark_count_dirty( $event_id );
		if ( is_wp_error( $dirty ) ) {
			return $dirty;
		}
		if ( ! fenix_write_verified_meta( $signup_id, 'fenix_guests', array_values( $guests ) ) ) {
			return new WP_Error( 'fenix_guest_registration_save', 'Anmälan kunde inte sparas. Försök igen.', array( 'status' => 500 ) );
		}
		$count_result = fenix_finish_count_change( $event_id, $count + 1 );
		if ( is_wp_error( $count_result ) ) {
			return $count_result;
		}

		return array(
			'guest' => $guest,
			'event' => array(
				'title'    => get_the_title( $event_id ),
				'date'     => $event_date,
				'time'     => sanitize_text_field( (string) get_post_meta( $event_id, 'event_time', true ) ),
				'location' => sanitize_text_field( (string) get_post_meta( $event_id, 'location', true ) ),
			),
			'host'  => array(
				'name'  => $host->display_name,
				'email' => $host->user_email,
			),
		);
	} );
	if ( is_wp_error( $result ) ) {
		return $result;
	}

	$guest       = $result['guest'];
	$event       = $result['event'];
	$host        = $result['host'];
	$date_object = DateTime::createFromFormat( '!Ymd', $event['date'], wp_timezone() );
	$date_label  = $date_object ? wp_date( 'j F Y', $date_object->getTimestamp() ) : $event['date'];
	$meeting     = sprintf(
		"Möte: %s\nDatum: %s\nTid: %s\nPlats: %s",
		$event['title'],
		$date_label,
		$event['time'] ? $event['time'] : 'Ej angiven',
		$event['location'] ? $event['location'] : 'Ej angiven'
	);
	$guest_message = sprintf(
		"Hej %s,\n\nDin gästanmälan till Affärsnätverket Fenix är registrerad. Det här mejlet bekräftar att vi har tagit emot din anmälan.\n\n%s\n\nVärd: %s\nVi ser fram emot att träffa dig!",
		$guest['name'],
		$meeting,
		$host['name']
	);
	$notification_message = sprintf(
		"Gäst anmäld till Affärsnätverket Fenix.\n\n%s\nGäst: %s\nFöretag: %s\nE-post: %s\nTelefon: %s\nBransch/expertområde: %s\nVärd: %s",
		$meeting,
		$guest['name'],
		$guest['company'] ? $guest['company'] : 'Ej angivet',
		$guest['email'],
		$guest['phone'],
		$guest['industry'],
		$host['name']
	);
	$guest_email_sent = wp_mail( $guest['email'], 'Bekräftelse på din gästanmälan', $guest_message );
	$host_email_sent  = wp_mail( $host['email'], 'En gäst är anmäld till mötet', $notification_message );
	$team_email       = 'info@natverketfenix.se';
	$team_email_sent  = strtolower( $team_email ) === strtolower( $host['email'] )
		? true
		: wp_mail( $team_email, 'Ny gästanmälan till Affärsnätverket Fenix', $notification_message );
	$email_status     = array(
		'guest'     => (bool) $guest_email_sent,
		'inviter'   => (bool) $host_email_sent,
		'team_lead' => (bool) $team_email_sent,
	);
	$all_emails_sent = ! in_array( false, $email_status, true );
	if ( ! $all_emails_sent ) {
		error_log( sprintf( 'Guest registration %s for event %d was saved, but one or more email notifications failed.', $guest['id'], $event_id ) );
	}

	return new WP_REST_Response(
		array(
			'message'       => $all_emails_sent
				? 'Din gästanmälan är registrerad. En bekräftelse har skickats till din e-post.'
				: 'Din gästanmälan är registrerad, men ett eller flera e-postmeddelanden kunde inte skickas. Kontakta info@natverketfenix.se vid frågor.',
			'email_status'  => $email_status,
		),
		201
	);
}

function fenix_remove_event_guest( WP_REST_Request $request ) {
	$signup_id = absint( $request->get_param( 'id' ) );
	$event_id = absint( get_post_meta( $signup_id, 'event_id', true ) );
	if ( ! $event_id ) {
		if ( ! get_post( $signup_id ) ) {
			return new WP_Error( 'fenix_signup_not_found', 'The signup does not exist.', array( 'status' => 404 ) );
		}
		return new WP_Error( 'fenix_invalid_event', 'Invalid event ID.', array( 'status' => 400 ) );
	}
	$guest_id = $request->get_param( 'guest_id' );
	return fenix_with_event_lock( $event_id, static function () use ( $signup_id, $guest_id, $event_id ) {
		wp_cache_delete( $signup_id, 'post_meta' );
		clean_post_cache( $signup_id );
		$signup = get_post( $signup_id );
		if ( ! $signup || 'event_signup' !== $signup->post_type || 'publish' !== $signup->post_status ) {
			return new WP_Error( 'fenix_signup_not_found', 'The signup does not exist.', array( 'status' => 404 ) );
		}
		$member_id = absint( get_post_meta( $signup_id, 'member_id', true ) );
		if ( $member_id !== get_current_user_id() && ! current_user_can( 'manage_options' ) ) {
			return new WP_Error( 'fenix_forbidden_signup', 'Du kan bara hantera dina egna gäster.', array( 'status' => 403 ) );
		}
		if ( get_post_meta( $signup_id, 'cancelled_at', true ) && ! get_post_meta( $signup_id, '_fenix_guests_independent', true ) ) {
			return new WP_Error( 'fenix_signup_cancelled', 'Gästanmälan är avbokad.', array( 'status' => 409 ) );
		}
		if ( absint( get_post_meta( $signup_id, 'event_id', true ) ) !== $event_id ) {
			return new WP_Error( 'fenix_signup_changed', 'The signup event changed; retry.', array( 'status' => 409 ) );
		}
		$count = fenix_prepare_event_count( $event_id );
		if ( is_wp_error( $count ) ) {
			return $count;
		}
		$is_counted = get_post_meta( $signup_id, 'cancelled_at', true )
			? (bool) get_post_meta( $signup_id, '_fenix_guests_independent', true )
			: fenix_current_member_signup( $event_id, $member_id ) === $signup_id;
		$guests = fenix_signup_guests( $signup_id );
		$remaining = array_values( array_filter( $guests, static function ( $guest ) use ( $guest_id ) {
			return $guest['id'] !== $guest_id;
		} ) );
		$removed_guest = null;
		foreach ( $guests as $guest ) {
			if ( $guest['id'] === $guest_id ) {
				$removed_guest = $guest;
				break;
			}
		}
		if ( null === $removed_guest ) {
			return new WP_Error( 'fenix_guest_not_found', 'The guest does not exist.', array( 'status' => 404 ) );
		}
		$guest_count_change = $is_counted && 'active' === $removed_guest['status'] ? 1 : 0;
		if ( $guest_count_change ) {
			$dirty = fenix_mark_count_dirty( $event_id );
			if ( is_wp_error( $dirty ) ) {
				return $dirty;
			}
		}
		if ( ! update_post_meta( $signup_id, 'fenix_guests', $remaining ) ) {
			return new WP_Error( 'fenix_guest_save_failed', 'The guest could not be removed.', array( 'status' => 500 ) );
		}
		if ( ! $guest_count_change ) {
			return new WP_REST_Response( array( 'removed' => true ) );
		}
		$result = fenix_finish_count_change( $event_id, $count - $guest_count_change );
		return is_wp_error( $result ) ? $result : new WP_REST_Response( array( 'removed' => true ) );
	} );
}

function fenix_get_member_directory_export() {
	$users = get_users( array( 'fields' => 'all' ) );
	usort(
		$users,
		static function ( $left, $right ) {
			$left_first  = get_user_meta( $left->ID, 'first_name', true );
			$left_last   = get_user_meta( $left->ID, 'last_name', true );
			$right_first = get_user_meta( $right->ID, 'first_name', true );
			$right_last  = get_user_meta( $right->ID, 'last_name', true );
			if ( '' === $left_first && '' === $left_last ) {
				$left_parts = preg_split( '/\s+/', trim( $left->display_name ) );
				$left_last  = array_pop( $left_parts );
				$left_first = implode( ' ', $left_parts );
			}
			if ( '' === $right_first && '' === $right_last ) {
				$right_parts = preg_split( '/\s+/', trim( $right->display_name ) );
				$right_last  = array_pop( $right_parts );
				$right_first = implode( ' ', $right_parts );
			}
			$left_last  = strtolower( remove_accents( $left_last ) );
			$right_last = strtolower( remove_accents( $right_last ) );
			$last_order  = strcmp( $left_last, $right_last );
			return 0 !== $last_order ? $last_order : strcmp( strtolower( remove_accents( $left_first ) ), strtolower( remove_accents( $right_first ) ) );
		}
	);

	$guests_by_member = array();
	foreach ( get_posts( array( 'post_type' => 'event_signup', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids' ) ) as $signup_id ) {
		$member_id = absint( get_post_meta( $signup_id, 'member_id', true ) );
		if ( ! $member_id || ! get_userdata( $member_id ) ) {
			continue;
		}
		foreach ( fenix_signup_guests( $signup_id ) as $guest ) {
			$guest['signup_id'] = (int) $signup_id;
			$guest['signup_cancelled'] = (bool) get_post_meta( $signup_id, 'cancelled_at', true )
				&& ! get_post_meta( $signup_id, '_fenix_guests_independent', true );
			$guests_by_member[ $member_id ][] = $guest;
		}
	}

	$directory = array();
	foreach ( $users as $user ) {
		$profile = fenix_get_member_profile_data( $user->ID );
		$acf     = $profile['acf'];
		$directory[] = array(
			'type'            => 'member',
			'user_id'         => (int) $user->ID,
			'name'            => $user->display_name,
			'company'         => isset( $acf['company'] ) && is_scalar( $acf['company'] ) ? (string) $acf['company'] : '',
			'expertise'       => isset( $acf['expertise'] ) && is_scalar( $acf['expertise'] ) ? (string) $acf['expertise'] : '',
			'specific_search' => isset( $acf['specific_search'] ) && is_scalar( $acf['specific_search'] ) ? (string) $acf['specific_search'] : '',
			'deputy'          => isset( $acf['deputy'] ) && is_scalar( $acf['deputy'] ) ? (string) $acf['deputy'] : '',
			'guest_name'      => null,
			'guest_email'     => null,
			'invited_by'      => null,
		);
		foreach ( isset( $guests_by_member[ $user->ID ] ) ? $guests_by_member[ $user->ID ] : array() as $guest ) {
			$directory[] = array(
				'type'            => 'guest',
				'id'              => $guest['id'],
				'signup_id'       => $guest['signup_id'],
				'status'          => $guest['status'],
				'signup_cancelled' => $guest['signup_cancelled'],
				'name'            => $guest['name'],
				'company'         => isset( $guest['company'] ) && is_scalar( $guest['company'] ) ? (string) $guest['company'] : '',
				'expertise'       => '',
				'specific_search' => '',
				'deputy'          => '',
				'guest_name'      => $guest['name'],
				'guest_email'     => isset( $guest['email'] ) && is_scalar( $guest['email'] ) ? (string) $guest['email'] : '',
				'invited_by'      => $user->display_name,
			);
		}
	}
	return rest_ensure_response( $directory );
}
