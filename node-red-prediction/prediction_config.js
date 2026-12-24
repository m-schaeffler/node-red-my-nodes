module.exports = function(RED) {
    function predictionConfigNode(config) {
        RED.nodes.createNode(this,config);
        var node = this;
        this.hourParts = Number( config.hourParts ?? 2 );
    }
    RED.nodes.registerType( "predictionConfig", predictionConfigNode );
}
