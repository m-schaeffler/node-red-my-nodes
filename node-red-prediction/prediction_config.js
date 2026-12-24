module.exports = function(RED) {
    function predictionConfigNode(config) {
        RED.nodes.createNode(this,config);
        var node = this;
        this.hourParts = Number( config.hourParts ?? 2 );

        this.getDayTime = function() {
            const now  = Temporal.Now.zonedDateTimeISO();
            return {
                day:  now.dayOfWeek - 1,
                time: Math.floor( node.hourParts * ( now.hour + now.minute / 60 ) )
            };
        }
    }
    RED.nodes.registerType( "predictionConfig", predictionConfigNode );
}
