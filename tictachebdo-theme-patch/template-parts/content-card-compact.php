<?php
/**
 * Carte compacte pour le fil horizontal d’accueil.
 *
 * @package Tictachebdo
 */
?>

<article <?php
$args    = ( isset( $args ) && is_array( $args ) ) ? $args : array();
$tth_une = ! empty( $args['une_rotate'] );
echo $tth_une ? 'id="une-rail-' . esc_attr( (string) get_the_ID() ) . '" ' : 'id="post-' . esc_attr( (string) get_the_ID() ) . '" ';
post_class( 'tth-stream-card' . ( tictachebdo_post_uses_placeholder_image() ? ' tth-stream-card--placeholder' : '' ) );
?> data-une-id="<?php the_ID(); ?>"<?php echo ( $tth_une && ! empty( $args['une_active'] ) ) ? ' hidden' : ''; ?>>
	<?php
	$is_video    = (bool) get_post_meta( get_the_ID(), TICTACHEBDO_FB_VIDEO_META, true );
	$placeholder = tictachebdo_post_uses_placeholder_image();
	$media_class = 'tth-stream-card-media' . ( $placeholder ? ' tth-stream-card-media--placeholder' : '' ) . ( $is_video ? ' tth-stream-card-media--video' : '' );
	?>
	<a class="<?php echo esc_attr( $media_class ); ?>" href="<?php the_permalink(); ?>" aria-hidden="true" tabindex="-1">
		<?php
		if ( has_post_thumbnail() ) {
			// Medium + lazy explicite : évite les 26 wp-post-image eager du rail/stream.
			if ( function_exists( 'tictachebdo_get_post_thumbnail_html' ) ) {
				echo tictachebdo_get_post_thumbnail_html( get_the_ID(), 'medium' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			} else {
				the_post_thumbnail(
					'medium',
					array(
						'loading'       => 'lazy',
						'decoding'      => 'async',
						'fetchpriority' => 'low',
					)
				);
			}
		} elseif ( ! $placeholder ) {
			printf( '<img src="%s" alt="" loading="lazy" decoding="async" />', esc_url( tictachebdo_get_post_media_url() ) );
		} else {
			printf( '<img src="%s" alt="" loading="lazy" decoding="async" />', esc_url( tictachebdo_post_placeholder_image_url() ) );
		}
		?>
	</a>

	<div class="tth-stream-card-body">
		<h3 class="tth-stream-card-title">
			<a href="<?php the_permalink(); ?>"><?php the_title(); ?></a>
		</h3>
		<div class="tth-stream-card-meta">
			<span class="tth-stream-card-cats"><?php tictachebdo_category_badge( 1 ); ?></span>
			<?php tictachebdo_posted_on(); ?>
			<?php if ( function_exists( 'tictachebdo_render_post_views' ) ) : ?>
				<?php tictachebdo_render_post_views( null, true ); ?>
			<?php endif; ?>
		</div>
	</div>
</article>
