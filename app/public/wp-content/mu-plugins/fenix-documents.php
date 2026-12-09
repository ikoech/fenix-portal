<?php
/**
 * Authenticated member document uploads and downloads.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'rest_api_init',
	static function () {
		$authenticated = static function () {
			return is_user_logged_in() && current_user_can( 'read' );
		};

		register_rest_route(
			'fenix/v1',
			'/documents',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => 'fenix_list_documents',
					'permission_callback' => $authenticated,
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => 'fenix_upload_document',
					'permission_callback' => $authenticated,
				),
			)
		);
		register_rest_route(
			'fenix/v1',
			'/documents/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => 'fenix_delete_document',
				'permission_callback' => $authenticated,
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
			'/documents/(?P<id>\d+)/download',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'fenix_download_document',
				'permission_callback' => $authenticated,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);
	}
);

function fenix_document_data( $post ) {
	$post_id = (int) $post->ID;
	$owner_id = absint( get_post_meta( $post_id, '_fenix_document_owner_id', true ) );
	if ( ! $owner_id ) {
		$owner_id = absint( get_post_meta( $post_id, 'uploaded_by', true ) );
	}
	if ( ! $owner_id ) {
		$owner_id = (int) $post->post_author;
	}
	$owner = get_userdata( $owner_id );
	$legacy_url = (string) get_post_meta( $post_id, 'file_url', true );
	$private_path = (string) get_post_meta( $post_id, '_fenix_document_private_path', true );
	$downloadable = (bool) fenix_resolve_document_path( $private_path ) || (bool) wp_http_validate_url( $legacy_url );

	return array(
		'id'            => $post_id,
		'title'         => get_the_title( $post_id ),
		'file_name'     => (string) ( get_post_meta( $post_id, 'file_name', true ) ?: get_the_title( $post_id ) ),
		'file_url'      => $private_path ? '' : $legacy_url,
		'download_url'  => rest_url( 'fenix/v1/documents/' . $post_id . '/download' ),
		'protected'     => '' !== $private_path,
		'downloadable'  => $downloadable,
		'upload_date'   => (string) ( get_post_meta( $post_id, 'upload_date', true ) ?: get_the_date( 'Ymd', $post_id ) ),
		'uploaded_by'   => $owner_id,
		'uploaded_name' => $owner ? $owner->display_name : 'Okänd medlem',
		'can_delete'    => $owner_id === get_current_user_id() || current_user_can( 'manage_options' ),
	);
}

function fenix_private_documents_directory() {
	return trailingslashit( dirname( untrailingslashit( ABSPATH ) ) ) . 'fenix-private-documents';
}

function fenix_resolve_document_path( $stored_path ) {
	$stored_path = trim( (string) $stored_path );
	if ( '' === $stored_path ) {
		return '';
	}

	$file_name = basename( wp_normalize_path( $stored_path ) );
	if ( '' === $file_name || '.' === $file_name || '..' === $file_name ) {
		return '';
	}

	$path = trailingslashit( fenix_private_documents_directory() ) . $file_name;
	return is_file( $path ) && is_readable( $path ) ? $path : '';
}

function fenix_list_documents() {
	$posts = get_posts(
		array(
			'post_type'      => 'document',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'orderby'        => 'date',
			'order'          => 'DESC',
		)
	);
	return rest_ensure_response( array_map( 'fenix_document_data', $posts ) );
}

function fenix_document_upload_types() {
	return array(
		'pdf'  => 'application/pdf',
		'doc'  => 'application/msword',
		'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
		'xls'  => 'application/vnd.ms-excel',
		'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		'ppt'  => 'application/vnd.ms-powerpoint',
		'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
		'txt'  => 'text/plain',
		'csv'  => 'text/csv',
		'jpg'  => 'image/jpeg',
		'jpeg' => 'image/jpeg',
		'png'  => 'image/png',
		'webp' => 'image/webp',
	);
}

function fenix_upload_document( WP_REST_Request $request ) {
	$file = isset( $_FILES['file'] ) ? $_FILES['file'] : null;
	if ( ! is_array( $file ) || empty( $file['tmp_name'] ) || ! is_uploaded_file( $file['tmp_name'] ) ) {
		return new WP_Error( 'fenix_document_required', 'Välj en fil att ladda upp.', array( 'status' => 400 ) );
	}
	if ( ! empty( $file['error'] ) ) {
		return new WP_Error( 'fenix_document_upload_failed', 'Filen kunde inte laddas upp.', array( 'status' => 400 ) );
	}
	if ( empty( $file['size'] ) || (int) $file['size'] > 10 * 1024 * 1024 ) {
		return new WP_Error( 'fenix_document_too_large', 'Filen får vara högst 10 MB.', array( 'status' => 400 ) );
	}

	$file_name = sanitize_file_name( (string) $file['name'] );
	$type = wp_check_filetype_and_ext( $file['tmp_name'], $file_name, fenix_document_upload_types() );
	$allowed = fenix_document_upload_types();
	if ( empty( $type['ext'] ) || empty( $type['type'] ) || ! isset( $allowed[ strtolower( $type['ext'] ) ] ) ) {
		return new WP_Error( 'fenix_document_type', 'Filtypen stöds inte. Använd PDF, Office-dokument, text, CSV eller bild.', array( 'status' => 400 ) );
	}

	$directory = fenix_private_documents_directory();
	if ( ! wp_mkdir_p( $directory ) || ! wp_is_writable( $directory ) ) {
		return new WP_Error( 'fenix_document_storage', 'Dokumentlagringen är inte tillgänglig.', array( 'status' => 500 ) );
	}
	$private_name = wp_generate_uuid4() . '-' . $file_name;
	$private_path = trailingslashit( $directory ) . $private_name;
	$title = trim( sanitize_text_field( $request->get_param( 'title' ) ) );
	if ( strlen( $title ) > 200 ) {
		return new WP_Error( 'fenix_document_title', 'Dokumentnamnet får innehålla högst 200 tecken.', array( 'status' => 400 ) );
	}
	if ( '' === $title ) {
		$title = $file_name;
	}
	$owner_id = get_current_user_id();

	if ( ! move_uploaded_file( $file['tmp_name'], $private_path ) ) {
		return new WP_Error( 'fenix_document_upload_failed', 'Filen kunde inte sparas.', array( 'status' => 500 ) );
	}

	$post_id = wp_insert_post(
		array(
			'post_type'   => 'document',
			'post_status' => 'publish',
			'post_title'  => $title,
			'post_author' => $owner_id,
		),
		true
	);
	if ( is_wp_error( $post_id ) || ! $post_id ) {
		wp_delete_file( $private_path );
		return new WP_Error( 'fenix_document_save_failed', 'Dokumentet kunde inte sparas.', array( 'status' => 500 ) );
	}

	$metadata = array(
		'_fenix_document_owner_id'    => $owner_id,
		'_fenix_document_private_path' => $private_path,
		'_fenix_document_mime_type'   => $type['type'],
		'file_name'                   => $file_name,
		'upload_date'                 => current_time( 'Ymd' ),
		'uploaded_by'                 => $owner_id,
	);
	foreach ( $metadata as $key => $value ) {
		update_post_meta( $post_id, $key, $value );
	}

	return new WP_REST_Response( fenix_document_data( get_post( $post_id ) ), 201 );
}

function fenix_get_document_post( $id ) {
	$post = get_post( $id );
	if ( ! $post || 'document' !== $post->post_type || 'publish' !== $post->post_status ) {
		return new WP_Error( 'fenix_document_not_found', 'Dokumentet finns inte.', array( 'status' => 404 ) );
	}
	return $post;
}

function fenix_delete_document( WP_REST_Request $request ) {
	$post = fenix_get_document_post( absint( $request['id'] ) );
	if ( is_wp_error( $post ) ) {
		return $post;
	}
	$data = fenix_document_data( $post );
	if ( ! $data['can_delete'] ) {
		return new WP_Error( 'fenix_document_forbidden', 'Du kan bara ta bort dina egna dokument.', array( 'status' => 403 ) );
	}

	$private_path = fenix_resolve_document_path(
		get_post_meta( $post->ID, '_fenix_document_private_path', true )
	);
	$result = wp_delete_post( $post->ID, true );
	if ( ! $result ) {
		return new WP_Error( 'fenix_document_delete_failed', 'Dokumentet kunde inte tas bort.', array( 'status' => 500 ) );
	}
	if ( $private_path && file_exists( $private_path ) ) {
		wp_delete_file( $private_path );
	}
	return rest_ensure_response( array( 'deleted' => true ) );
}

function fenix_download_document( WP_REST_Request $request ) {
	$post = fenix_get_document_post( absint( $request['id'] ) );
	if ( is_wp_error( $post ) ) {
		return $post;
	}
	$stored_private_path = (string) get_post_meta( $post->ID, '_fenix_document_private_path', true );
	$private_path = fenix_resolve_document_path( $stored_private_path );
	$legacy_url = (string) get_post_meta( $post->ID, 'file_url', true );
	if ( '' === $stored_private_path ) {
		return new WP_REST_Response( array( 'redirect_url' => $legacy_url ), 200 );
	}
	if ( ! is_file( $private_path ) || ! is_readable( $private_path ) ) {
		return new WP_Error( 'fenix_document_missing', 'Filen finns inte längre.', array( 'status' => 404 ) );
	}

	$file_name = sanitize_file_name( (string) ( get_post_meta( $post->ID, 'file_name', true ) ?: get_the_title( $post->ID ) ) );
	$mime_type = (string) ( get_post_meta( $post->ID, '_fenix_document_mime_type', true ) ?: 'application/octet-stream' );
	nocache_headers();
	header( 'Content-Type: ' . $mime_type );
	header( 'Content-Disposition: attachment; filename="' . addcslashes( $file_name, '"\\' ) . '"' );
	header( 'Content-Length: ' . filesize( $private_path ) );
	readfile( $private_path );
	exit;
}
