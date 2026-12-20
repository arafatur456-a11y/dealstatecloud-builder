<?php
/**
 * wp-admin: the public profile on an account's screen, and the agent and developer of listings and projects.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Content\Admin;
use DealState\Content\Model;

defined( 'ABSPATH' ) || exit;

/**
 * Users → Profile (or an account's edit screen): "Public profile" for agent and developer accounts, with name,
 * title and bio in English and Arabic, a photo, phone, WhatsApp, whether to show the email address and, for
 * agents, the FAL licence. Phone, WhatsApp and the licence use the meta keys livix-saas reads, so the ERP contact
 * gets them too. The listing and project editors get an "Agent and developer" box.
 */
final class ProfilesAdmin {
	const NONCE = 'dsb_people_nonce';

	/** Hooks. */
	public static function boot(): void {
		add_action( 'show_user_profile', array( self::class, 'fields' ) );
		add_action( 'edit_user_profile', array( self::class, 'fields' ) );
		add_action( 'personal_options_update', array( self::class, 'save_fields' ) );
		add_action( 'edit_user_profile_update', array( self::class, 'save_fields' ) );
		add_action( 'admin_enqueue_scripts', array( self::class, 'assets' ) );
		add_action( 'add_meta_boxes_' . Model::PROPERTY, array( self::class, 'box' ) );
		add_action( 'add_meta_boxes_' . Model::PROJECT, array( self::class, 'box' ) );
		add_action( 'save_post_' . Model::PROPERTY, array( self::class, 'save_box' ), 20, 2 );
		add_action( 'save_post_' . Model::PROJECT, array( self::class, 'save_box' ), 20, 2 );
	}

	/**
	 * The media picker on account screens (for those who may upload).
	 *
	 * @param string $hook Admin page.
	 */
	public static function assets( $hook ): void {
		if ( ! in_array( $hook, array( 'profile.php', 'user-edit.php' ), true ) || ! current_user_can( 'upload_files' ) ) {
			return;
		}
		wp_enqueue_media();
		wp_enqueue_style( 'dealstate-admin', get_theme_file_uri( 'assets/admin.css' ), array(), DEALSTATE_VERSION );
		wp_enqueue_script( 'dealstate-admin', get_theme_file_uri( 'assets/admin.js' ), array( 'jquery' ), DEALSTATE_VERSION, true );
		wp_localize_script(
			'dealstate-admin',
			'dsbAdmin',
			array(
				'choose' => __( 'Choose', 'dealstate' ),
				'use'    => __( 'Use', 'dealstate' ),
			)
		);
	}

	/**
	 * Text in both languages: "English · العربية".
	 *
	 * @param string $en English.
	 * @param string $ar Arabic.
	 * @return string
	 */
	private static function both( string $en, string $ar ): string {
		return $en . ' · ' . $ar;
	}

	/**
	 * The "Public profile" fields.
	 *
	 * @param \WP_User $user Account.
	 */
	public static function fields( $user ): void {
		$kind = Profiles::kind( $user );
		if ( '' === $kind ) {
			return;
		}
		$meta = static function ( string $key ) use ( $user ): string {
			return (string) get_user_meta( $user->ID, $key, true );
		};
		wp_nonce_field( 'dsb_profile_' . $user->ID, 'dsb_profile_nonce' );
		echo '<div id="dsb-profile"><h2>' . esc_html( self::both( 'Public profile', 'الملف العام' ) ) . '</h2>';
		if ( get_user_meta( $user->ID, Profiles::META_PENDING, true ) ) {
			echo '<p class="description">' . esc_html( self::both( 'This account waits for approval in livix-saas; its profile is shown once it is approved.', 'هذا الحساب بانتظار الموافقة في livix-saas؛ يظهر ملفه بعد الموافقة.' ) ) . '</p>';
		}
		echo '<table class="form-table" role="presentation"><tbody>';
		$url = Router::url( Settings::main_lang(), Profiles::PATH[ $kind ] . '/' . $user->user_nicename );
		printf(
			'<tr><th scope="row">%s</th><td><label><input type="checkbox" name="dsb_profile[public]" value="1"%s> %s</label><p class="description">%s <span dir="ltr">%s</span></p></td></tr>',
			esc_html( self::both( 'Show', 'إظهار' ) ),
			checked( '1', $meta( Profiles::META_PUBLIC ), false ),
			esc_html( self::both( 'Show a public profile page on the site, linked from my listings and projects', 'إظهار صفحة ملف عامة في الموقع مرتبطة بعقاراتي ومشاريعي' ) ),
			esc_html( self::both( 'Address:', 'العنوان:' ) ),
			esc_html( $url )
		);
		$labels = array(
			'name'  => self::both( 'Name', 'الاسم' ),
			'title' => self::both( 'Title', 'المسمى' ),
			'bio'   => self::both( 'About', 'نبذة' ),
		);
		foreach ( Profiles::TEXTS as $key ) {
			echo '<tr><th scope="row">' . esc_html( $labels[ $key ] ) . '</th><td>';
			foreach ( array(
				'en' => 'English',
				'ar' => 'العربية',
			) as $lang => $lang_label ) {
				$name  = 'dsb_profile[' . $key . '_' . $lang . ']';
				$value = $meta( Profiles::META_TEXT . $key . '_' . $lang );
				$id    = 'dsb-profile-' . $key . '-' . $lang;
				printf( '<label for="%s" style="display:block">%s</label>', esc_attr( $id ), esc_html( $lang_label ) );
				if ( 'bio' === $key ) {
					printf( '<textarea id="%s" name="%s" rows="5" class="large-text" dir="%s" maxlength="3000">%s</textarea>', esc_attr( $id ), esc_attr( $name ), 'ar' === $lang ? 'rtl' : 'ltr', esc_textarea( $value ) );
				} else {
					printf( '<input id="%s" type="text" name="%s" value="%s" class="regular-text" dir="%s" maxlength="80">', esc_attr( $id ), esc_attr( $name ), esc_attr( $value ), 'ar' === $lang ? 'rtl' : 'ltr' );
				}
			}
			echo '</td></tr>';
		}
		echo '<tr><th scope="row">' . esc_html( self::both( 'Photo', 'الصورة' ) ) . '</th><td>';
		if ( current_user_can( 'upload_files' ) ) {
			Admin::media_single( 'dsb_profile[photo]', '', $meta( Profiles::META_PHOTO ) );
		} else {
			$photo = $meta( Profiles::META_PHOTO );
			echo '' !== $photo ? '<img src="' . esc_url( Settings::media_url( $photo ) ) . '" alt="" width="96">' : '<p class="description">' . esc_html( self::both( 'An administrator adds the photo.', 'يضيف المسؤول الصورة.' ) ) . '</p>';
		}
		echo '</td></tr>';
		foreach ( array(
			Profiles::META_PHONE    => self::both( 'Phone', 'الجوال' ),
			Profiles::META_WHATSAPP => self::both( 'WhatsApp', 'واتساب' ),
		) as $key => $label ) {
			printf(
				'<tr><th scope="row"><label for="dsb-profile-%1$s">%2$s</label></th><td><input id="dsb-profile-%1$s" type="tel" name="dsb_profile[%1$s]" value="%3$s" class="regular-text" dir="ltr" placeholder="+9665XXXXXXXX"></td></tr>',
				esc_attr( $key ),
				esc_html( $label ),
				esc_attr( $meta( $key ) )
			);
		}
		printf(
			'<tr><th scope="row">%s</th><td><label><input type="checkbox" name="dsb_profile[show_email]" value="1"%s> %s</label></td></tr>',
			esc_html( self::both( 'Email', 'البريد' ) ),
			checked( '1', $meta( Profiles::META_SHOW_EMAIL ), false ),
			esc_html( self::both( 'Show my email address on the profile', 'إظهار بريدي الإلكتروني في الملف' ) )
		);
		if ( 'agent' === $kind ) {
			printf(
				'<tr><th scope="row"><label for="dsb-profile-fal">%s</label></th><td><input id="dsb-profile-fal" type="text" name="dsb_profile[fal]" value="%s" class="regular-text" dir="ltr" inputmode="numeric" pattern="\d{10}" maxlength="10"><p class="description">%s</p></td></tr>',
				esc_html( self::both( 'FAL licence', 'رخصة فال' ) ),
				esc_attr( $meta( Profiles::META_FAL ) ),
				esc_html( self::both( '10 digits; shown on the profile.', '10 أرقام؛ تظهر في الملف.' ) )
			);
		}
		echo '</tbody></table></div>';
	}

	/**
	 * Saves the "Public profile" fields (WordPress has checked the account form's own nonce and edit_user).
	 *
	 * @param int $user_id Account.
	 */
	public static function save_fields( $user_id ): void {
		$user = get_userdata( (int) $user_id );
		if ( ! $user || '' === Profiles::kind( $user ) || ! current_user_can( 'edit_user', $user->ID ) ) {
			return;
		}
		if ( ! isset( $_POST['dsb_profile_nonce'] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST['dsb_profile_nonce'] ) ), 'dsb_profile_' . $user->ID ) ) {
			return;
		}
		$form = isset( $_POST['dsb_profile'] ) && is_array( $_POST['dsb_profile'] ) ? wp_unslash( $_POST['dsb_profile'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- each value below.
		$text = static function ( string $key, int $max, bool $multiline = false ) use ( $form ): string {
			$value = isset( $form[ $key ] ) && is_string( $form[ $key ] ) ? $form[ $key ] : '';
			$value = $multiline ? sanitize_textarea_field( $value ) : sanitize_text_field( $value );
			return mb_substr( $value, 0, $max );
		};
		$flag = static function ( string $key ) use ( $form ): string {
			return isset( $form[ $key ] ) && '1' === $form[ $key ] ? '1' : '';
		};
		$set  = static function ( string $key, string $value ) use ( $user ): void {
			if ( '' === $value ) {
				delete_user_meta( $user->ID, $key );
			} else {
				update_user_meta( $user->ID, $key, $value );
			}
		};
		$set( Profiles::META_PUBLIC, $flag( 'public' ) );
		$set( Profiles::META_SHOW_EMAIL, $flag( 'show_email' ) );
		foreach ( Profiles::TEXTS as $key ) {
			foreach ( array( 'en', 'ar' ) as $lang ) {
				$set( Profiles::META_TEXT . $key . '_' . $lang, 'bio' === $key ? $text( $key . '_' . $lang, 3000, true ) : $text( $key . '_' . $lang, 80 ) );
			}
		}
		if ( current_user_can( 'upload_files' ) && array_key_exists( 'photo', $form ) ) {
			$photo = $text( 'photo', 40 );
			$set( Profiles::META_PHOTO, preg_match( '/^wp:(\d+)$/', $photo, $m ) && wp_attachment_is_image( (int) $m[1] ) ? $photo : '' );
		}
		foreach ( array( Profiles::META_PHONE, Profiles::META_WHATSAPP ) as $key ) {
			$phone = preg_replace( '/[^\d+]/', '', $text( $key, 30 ) );
			$set( $key, preg_match( '/^\+?\d{6,15}$/', $phone ) ? $phone : '' );
		}
		if ( 'agent' === Profiles::kind( $user ) ) {
			$fal = preg_replace( '/\D/', '', $text( 'fal', 20 ) );
			$set( Profiles::META_FAL, 10 === strlen( $fal ) ? $fal : '' );
		}
	}

	/**
	 * The "Agent and developer" box (not on a project's units: they follow the project).
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function box( $post ): void {
		if ( Model::PROPERTY === $post->post_type && get_post_meta( $post->ID, Model::UNIT_OF, true ) ) {
			return;
		}
		add_meta_box( 'dsb-people', self::both( 'Agent and developer', 'الوسيط والمطوّر' ), array( self::class, 'box_html' ), null, 'side', 'default' );
	}

	/**
	 * The box's selects.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function box_html( $post ): void {
		wp_nonce_field( 'dsb_people_' . $post->ID, self::NONCE );
		foreach ( array(
			'agent'     => array( Profiles::META_AGENT, self::both( 'Agent', 'الوسيط' ) ),
			'developer' => array( Profiles::META_DEVELOPER, self::both( 'Developer', 'المطوّر' ) ),
		) as $kind => [ $meta, $label ] ) {
			$current = (int) get_post_meta( $post->ID, $meta, true );
			printf( '<p><label for="dsb-people-%1$s"><strong>%2$s</strong></label><br><select id="dsb-people-%1$s" name="dsb_people[%1$s]" style="width:100%%">', esc_attr( $kind ), esc_html( $label ) );
			echo '<option value="">' . esc_html( self::both( 'None', 'لا يوجد' ) ) . '</option>';
			foreach ( Profiles::accounts( $kind ) as $user ) {
				$note = Profiles::is_public( $user ) ? '' : ' — ' . self::both( 'no public profile', 'بلا ملف عام' );
				printf( '<option value="%d"%s>%s</option>', (int) $user->ID, selected( $current, $user->ID, false ), esc_html( $user->display_name . $note ) );
			}
			echo '</select></p>';
		}
		echo '<p class="description">' . esc_html( self::both( 'Accounts with an agent or developer role. Their public profile is linked from this page.', 'حسابات بدور وسيط أو مطوّر. يُربط ملفها العام من هذه الصفحة.' ) ) . '</p>';
	}

	/**
	 * Saves the box.
	 *
	 * @param int      $post_id Post.
	 * @param \WP_Post $post    Post.
	 */
	public static function save_box( $post_id, $post ): void {
		if ( ! isset( $_POST[ self::NONCE ], $_POST['post_ID'] ) || (int) $_POST['post_ID'] !== (int) $post_id ) {
			return;
		}
		if ( ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST[ self::NONCE ] ) ), 'dsb_people_' . $post_id ) || ! current_user_can( 'edit_post', $post_id ) || wp_is_post_revision( $post_id ) ) {
			return;
		}
		$form = isset( $_POST['dsb_people'] ) && is_array( $_POST['dsb_people'] ) ? array_map( 'absint', wp_unslash( $_POST['dsb_people'] ) ) : array();
		foreach ( array(
			'agent'     => Profiles::META_AGENT,
			'developer' => Profiles::META_DEVELOPER,
		) as $kind => $meta ) {
			$user = get_userdata( (int) ( $form[ $kind ] ?? 0 ) );
			if ( $user && Profiles::kind( $user ) === $kind ) {
				update_post_meta( $post_id, $meta, (int) $user->ID );
			} else {
				delete_post_meta( $post_id, $meta );
			}
		}
	}
}
